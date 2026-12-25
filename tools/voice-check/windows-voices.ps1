# Asks the Japanese voices installed on this Windows PC how they read each text, and
# writes the phoneme ids each voice reports. Everything goes to a memory stream, so
# nothing is played. check.mjs runs this script and compares the readings.
#
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File windows-voices.ps1 -In texts.json -Out readings.json
#   texts.json:    [{"key": "ohayou:say", "text": "..."}, ...]
#   readings.json: [{"voice": "...", "source": "browser" or "desktop", "readings": {"ohayou:say": [ids], ...}}, ...]
# Without -In it only lists the voices.
param(
    [string]$In = "",
    [string]$Out = ""
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -ReferencedAssemblies Microsoft.CSharp, System.Core, System.Windows.Forms -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public class VoiceTap
{
    // The dispinterface _ISpeechVoiceEvents and its Phoneme event.
    static readonly Guid VoiceEvents = new Guid("A372ACD1-3BEF-4BBD-8FFB-CB3E2B416AF8");
    const int PhonemeEvent = 6;
    const int InterestPhoneme = 64;
    const int SpeakAsync = 1;

    public delegate void PhonemeHandler(int streamNumber, object streamPosition, int duration, short nextPhoneId, int feature, short currentPhoneId);

    static dynamic Create(string progId)
    {
        return Activator.CreateInstance(Type.GetTypeFromProgID(progId, true));
    }

    static dynamic Tokens(string category)
    {
        dynamic source = Create("SAPI.SpObjectTokenCategory");
        source.SetId(category, false);
        return source.EnumerateTokens();
    }

    /** The descriptions of the voices in a category whose language is Japanese (0x411). */
    public static string[] JapaneseVoices(string category)
    {
        var names = new List<string>();
        dynamic tokens;
        try
        {
            tokens = Tokens(category);
        }
        catch (Exception)
        {
            return names.ToArray();
        }
        for (int index = 0; index < (int)tokens.Count; index++)
        {
            dynamic token = tokens.Item(index);
            string language = (string)token.GetAttribute("Language");
            if (language != null && language.ToLowerInvariant().Contains("411"))
            {
                names.Add((string)token.GetDescription());
            }
        }
        return names.ToArray();
    }

    /** The phoneme ids the named voice reports for the text. Nothing is played. */
    public static int[] Run(string category, string voiceName, string text)
    {
        dynamic tokens = Tokens(category);
        dynamic chosen = null;
        for (int index = 0; index < (int)tokens.Count; index++)
        {
            dynamic token = tokens.Item(index);
            if ((string)token.GetDescription() == voiceName)
            {
                chosen = token;
                break;
            }
        }
        if (chosen == null)
        {
            throw new ArgumentException("No voice named " + voiceName);
        }
        dynamic voice = Create("SAPI.SpVoice");
        dynamic stream = Create("SAPI.SpMemoryStream");
        voice.Voice = chosen;
        voice.AudioOutputStream = stream;
        voice.EventInterests = InterestPhoneme;
        var ids = new List<int>();
        PhonemeHandler handler = delegate(int streamNumber, object streamPosition, int duration, short nextPhoneId, int feature, short currentPhoneId)
        {
            ids.Add(currentPhoneId);
        };
        ComEventsHelper.Combine(voice, VoiceEvents, PhonemeEvent, handler);
        try
        {
            voice.Speak(text, SpeakAsync);
            int waited = 0;
            while (!(bool)voice.WaitUntilDone(50))
            {
                System.Windows.Forms.Application.DoEvents();
                waited += 50;
                if (waited > 60000)
                {
                    throw new TimeoutException("The voice did not finish in 60 seconds.");
                }
            }
            System.Windows.Forms.Application.DoEvents();
        }
        finally
        {
            ComEventsHelper.Remove(voice, VoiceEvents, PhonemeEvent, handler);
        }
        return ids.ToArray();
    }
}
"@

# The voices a browser lists, then the older desktop voices.
$categories = @(
    @{ source = "browser"; id = "HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Speech_OneCore\Voices" },
    @{ source = "desktop"; id = "HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Speech\Voices" }
)

$found = @()
foreach ($category in $categories) {
    foreach ($name in [VoiceTap]::JapaneseVoices($category.id)) {
        $found += [pscustomobject]@{ voice = $name; source = $category.source; category = $category.id }
    }
}

if (-not $In) {
    "Japanese voices on this PC:"
    $found | ForEach-Object { "  $($_.voice) ($($_.source))" }
    return
}
if ($found.Count -eq 0) {
    throw "This PC has no Japanese voice. Add one in Settings > Time & language > Speech."
}

$texts = Get-Content -Raw -Encoding UTF8 -Path $In | ConvertFrom-Json
$result = @()
foreach ($entry in $found) {
    $readings = [ordered]@{}
    foreach ($item in $texts) {
        if ([string]::IsNullOrEmpty($item.text)) {
            throw "The text for '$($item.key)' is empty."
        }
        $ids = [VoiceTap]::Run($entry.category, $entry.voice, $item.text)
        if ($ids.Length -eq 0) {
            throw "The voice '$($entry.voice)' reported no phonemes for '$($item.key)'."
        }
        $readings[$item.key] = $ids
    }
    $result += [pscustomobject]([ordered]@{ voice = $entry.voice; source = $entry.source; readings = $readings })
    "measured: $($entry.voice) ($($entry.source)), $($readings.Count) texts"
}
$json = ConvertTo-Json -InputObject @($result) -Depth 6 -Compress
[System.IO.File]::WriteAllText($Out, $json, (New-Object System.Text.UTF8Encoding($false)))
