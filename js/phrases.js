// The phrase catalog. Every fact the page and the assistant show about a phrase comes
// from this file: the Japanese, its reading, the romaji, the meaning and the usage note.
// Romaji is Hepburn without macrons: long vowels are written out (ou, uu, ee, oo).
// A few phrases also have "say": the text handed to the device's voice, for a phrase whose
// written form a speech engine can read in two ways. "say" is never shown, and it must read
// exactly as the romaji does: tools/voice-check measures that on real voices.

export const SITUATIONS = [
  { id: "greetings", name: "Greetings and thanks", blurb: "The words you use all day, every day." },
  { id: "restaurant", name: "Restaurants and cafes", blurb: "From walking in to paying the bill." },
  { id: "train", name: "Trains and getting around", blurb: "Tickets, platforms and directions." },
  { id: "shopping", name: "Shopping", blurb: "Prices, sizes and paying." },
  { id: "lodging", name: "Hotels and ryokan", blurb: "Checking in, baths and luggage." },
  { id: "help", name: "Trouble and emergencies", blurb: "When something goes wrong." },
];

export const PHRASES = [
  // Greetings and thanks
  { id: "ohayou", situation: "greetings", jp: "おはようございます", kana: "おはようございます", romaji: "ohayou gozaimasu", en: "Good morning", note: "Polite. Used until about 10 or 11 in the morning. With friends, just ohayou." },
  { id: "konnichiwa", situation: "greetings", jp: "こんにちは", kana: "こんにちは", romaji: "konnichiwa", en: "Hello / Good afternoon", note: "Daytime greeting. The last sound is written は but read wa." },
  { id: "konbanwa", situation: "greetings", jp: "こんばんは", kana: "こんばんは", romaji: "konbanwa", en: "Good evening", note: "Used after dark. The last sound is written は but read wa." },
  { id: "arigatou", situation: "greetings", jp: "ありがとうございます", kana: "ありがとうございます", romaji: "arigatou gozaimasu", en: "Thank you", note: "Polite. Safe with anyone. With friends, just arigatou." },
  { id: "sumimasen", situation: "greetings", jp: "すみません", kana: "すみません", romaji: "sumimasen", en: "Excuse me / I'm sorry", note: "The most useful word in Japan: to get attention, to apologize lightly, and even to say thanks for a favor." },
  { id: "onegaishimasu", situation: "greetings", jp: "お願いします", kana: "おねがいします", romaji: "onegaishimasu", en: "Please (I ask this of you)", note: "Add it after what you want: koohii, onegaishimasu. Also said when handing something over to staff." },
  { id: "hajimemashite", situation: "greetings", jp: "はじめまして", kana: "はじめまして", romaji: "hajimemashite", en: "Nice to meet you", note: "Only the first time you meet someone. Often followed by your name and yoroshiku onegaishimasu." },
  { id: "wakarimasen", situation: "greetings", jp: "わかりません", kana: "わかりません", romaji: "wakarimasen", en: "I don't understand", note: "Polite. For a language you do not speak, say nihongo ga wakarimasen." },

  // Restaurants and cafes
  { id: "futari", situation: "restaurant", jp: "二人です", kana: "ふたりです", romaji: "futari desu", en: "Two people (a table for two)", note: "The answer to nanmei-sama desu ka (how many people?). One person is hitori desu, three is sannin desu." },
  { id: "menyuu", situation: "restaurant", jp: "メニューをください", kana: "めにゅーをください", romaji: "menyuu o kudasai", en: "The menu, please", note: "For an English menu: eigo no menyuu wa arimasu ka. The particle を is read o." },
  { id: "korewo", situation: "restaurant", jp: "これをください", kana: "これをください", romaji: "kore o kudasai", en: "This one, please", note: "Point at the menu or the plastic food model and say it. Works in shops too." },
  { id: "osusume", situation: "restaurant", jp: "おすすめは何ですか", kana: "おすすめはなんですか", romaji: "osusume wa nan desu ka", en: "What do you recommend?", note: "The particle は is read wa. Staff usually answer with the house specialty." },
  { id: "omizu", situation: "restaurant", jp: "お水をください", kana: "おみずをください", romaji: "omizu o kudasai", en: "Water, please", note: "Water is free in almost every restaurant. Hot tea is ocha." },
  { id: "arerugii", situation: "restaurant", jp: "アレルギーがあります", kana: "あれるぎーがあります", romaji: "arerugii ga arimasu", en: "I have an allergy", note: "Say the food first: tamago (egg), nyuuseihin (dairy), komugi (wheat), ebi (shrimp), kani (crab), soba (buckwheat), rakkasei (peanut)." },
  { id: "okaikei", situation: "restaurant", jp: "お会計をお願いします", kana: "おかいけいをおねがいします", romaji: "okaikei o onegaishimasu", en: "The bill, please", note: "In many places you pay at the register by the door, not at the table. There is no tipping." },
  { id: "gochisousama", situation: "restaurant", jp: "ごちそうさまでした", kana: "ごちそうさまでした", romaji: "gochisousama deshita", en: "Thank you for the meal", note: "Said after eating, to the staff as you leave. Before eating, people say itadakimasu." },

  // Trains and getting around
  { id: "ekidoko", situation: "train", jp: "駅はどこですか", kana: "えきはどこですか", romaji: "eki wa doko desu ka", en: "Where is the station?", note: "Swap eki for any place: toire (toilet), basutei (bus stop), deguchi (exit)." },
  { id: "kippu", situation: "train", jp: "切符を一枚ください", kana: "きっぷをいちまいください", romaji: "kippu o ichimai kudasai", en: "One ticket, please", note: "Mai counts flat things. Two tickets is nimai. Add the place first: Kyouto made (to Kyoto)." },
  { id: "ikimasuka", situation: "train", jp: "この電車は東京に行きますか", kana: "このでんしゃはとうきょうにいきますか", romaji: "kono densha wa toukyou ni ikimasu ka", en: "Does this train go to Tokyo?", note: "Swap Toukyou for your stop. For a bus, say kono basu." },
  { id: "nanbansen", situation: "train", jp: "何番線ですか", kana: "なんばんせんですか", say: "なん番線ですか", romaji: "nanbansen desu ka", en: "Which platform is it?", note: "The answer is a number plus bansen: ichi-bansen is platform 1." },
  { id: "norikae", situation: "train", jp: "乗り換えはありますか", kana: "のりかえはありますか", romaji: "norikae wa arimasu ka", en: "Do I need to transfer?", note: "Norikae is a change of trains. No transfer is norikae nashi." },
  { id: "tsugi", situation: "train", jp: "次の駅はどこですか", kana: "つぎのえきはどこですか", romaji: "tsugi no eki wa doko desu ka", en: "What is the next station?", note: "Tsugi means next. Announcements say tsugi wa ... desu." },
  { id: "orimasu", situation: "train", jp: "降ります", kana: "おります", say: "おります", romaji: "orimasu", en: "I'm getting off", note: "Say it with sumimasen on a crowded train and people make way." },
  { id: "takushii", situation: "train", jp: "ここまでお願いします", kana: "ここまでおねがいします", romaji: "koko made onegaishimasu", en: "To this place, please (taxi)", note: "Show the driver the address or a map as you say it. Taxi doors open and close by themselves." },

  // Shopping
  { id: "ikura", situation: "shopping", jp: "いくらですか", kana: "いくらですか", romaji: "ikura desu ka", en: "How much is it?", note: "Prices are said in en (yen). Sen is a thousand, hyaku is a hundred." },
  { id: "miteiru", situation: "shopping", jp: "見ているだけです", kana: "みているだけです", romaji: "mite iru dake desu", en: "I'm just looking", note: "A polite answer when staff greet you with irasshaimase and ask what you need." },
  { id: "shichaku", situation: "shopping", jp: "試着してもいいですか", kana: "しちゃくしてもいいですか", romaji: "shichaku shite mo ii desu ka", en: "May I try it on?", note: "Shoes come off before the fitting room in many shops." },
  { id: "ookii", situation: "shopping", jp: "もっと大きいのはありますか", kana: "もっとおおきいのはありますか", romaji: "motto ookii no wa arimasu ka", en: "Do you have a bigger one?", note: "Smaller is chiisai: motto chiisai no wa arimasu ka." },
  { id: "kaado", situation: "shopping", jp: "カードは使えますか", kana: "かーどはつかえますか", romaji: "kaado wa tsukaemasu ka", en: "Can I pay by card?", note: "Cash is genkin. Small shops and shrines may take cash only." },
  { id: "fukuro", situation: "shopping", jp: "袋はいりません", kana: "ふくろはいりません", say: "袋は要りません", romaji: "fukuro wa irimasen", en: "I don't need a bag", note: "Shops charge a few yen for plastic bags. To ask for one: fukuro o kudasai." },
  { id: "menzei", situation: "shopping", jp: "免税できますか", kana: "めんぜいできますか", romaji: "menzei dekimasu ka", en: "Can I buy this tax-free?", note: "Tax-free shops ask to see your passport at the register." },
  { id: "betsubetsu", situation: "shopping", jp: "別々に包んでください", kana: "べつべつにつつんでください", say: "別々につつんでください", romaji: "betsubetsu ni tsutsunde kudasai", en: "Please wrap them separately", note: "Useful for gifts. Gift wrapping is purezento you." },

  // Hotels and ryokan
  { id: "chekkuin", situation: "lodging", jp: "チェックインをお願いします", kana: "ちぇっくいんをおねがいします", romaji: "chekkuin o onegaishimasu", en: "I'd like to check in", note: "Staff will ask for your name (onamae) and passport (pasupooto)." },
  { id: "yoyaku", situation: "lodging", jp: "予約しています", kana: "よやくしています", romaji: "yoyaku shite imasu", en: "I have a reservation", note: "Follow with your name: Sumisu desu (I'm Smith)." },
  { id: "nimotsu", situation: "lodging", jp: "荷物を預かってもらえますか", kana: "にもつをあずかってもらえますか", romaji: "nimotsu o azukatte moraemasu ka", en: "Could you keep my luggage?", note: "Most hotels hold bags before check-in and after check-out for free." },
  { id: "choushoku", situation: "lodging", jp: "朝食は何時ですか", kana: "ちょうしょくはなんじですか", romaji: "choushoku wa nanji desu ka", en: "What time is breakfast?", note: "Nanji means what time. Dinner is yuushoku." },
  { id: "ofuro", situation: "lodging", jp: "お風呂はどこですか", kana: "おふろはどこですか", romaji: "ofuro wa doko desu ka", en: "Where is the bath?", note: "In a shared bath, wash at the shower stools first. The tub is only for soaking." },
  { id: "waifai", situation: "lodging", jp: "Wi-Fiのパスワードは何ですか", kana: "わいふぁいのぱすわーどはなんですか", say: "ワイファイのパスワードは何ですか", romaji: "waifai no pasuwaado wa nan desu ka", en: "What is the Wi-Fi password?", note: "Wi-Fi is said waifai in Japanese." },
  { id: "kagi", situation: "lodging", jp: "鍵をなくしました", kana: "かぎをなくしました", romaji: "kagi o nakushimashita", en: "I lost my key", note: "Nakushimashita works for anything lost: saifu (wallet), kippu (ticket)." },
  { id: "chekkuauto", situation: "lodging", jp: "チェックアウトは何時ですか", kana: "ちぇっくあうとはなんじですか", romaji: "chekkuauto wa nanji desu ka", en: "What time is check-out?", note: "Ten or eleven in the morning is common." },

  // Trouble and emergencies
  { id: "tasukete", situation: "help", jp: "助けてください", kana: "たすけてください", romaji: "tasukete kudasai", en: "Please help me", note: "For real emergencies. Police is 110 and ambulance or fire is 119, from any phone, free." },
  { id: "kyuukyuusha", situation: "help", jp: "救急車を呼んでください", kana: "きゅうきゅうしゃをよんでください", romaji: "kyuukyuusha o yonde kudasai", en: "Please call an ambulance", note: "The number is 119, from any phone, and the call is free. Say kyuukyuu desu (it is an emergency)." },
  { id: "keisatsu", situation: "help", jp: "警察を呼んでください", kana: "けいさつをよんでください", romaji: "keisatsu o yonde kudasai", en: "Please call the police", note: "The number is 110. Small police boxes called kouban are near most stations." },
  { id: "michini", situation: "help", jp: "道に迷いました", kana: "みちにまよいました", romaji: "michi ni mayoimashita", en: "I'm lost", note: "Show a map or address after saying it. Station staff and kouban officers help with directions." },
  { id: "byouin", situation: "help", jp: "病院はどこですか", kana: "びょういんはどこですか", romaji: "byouin wa doko desu ka", en: "Where is the hospital?", note: "Careful: byouin is hospital, biyouin is a hair salon." },
  { id: "itai", situation: "help", jp: "ここが痛いです", kana: "ここがいたいです", romaji: "koko ga itai desu", en: "It hurts here", note: "Point as you say it. Head is atama, stomach is onaka, tooth is ha." },
  { id: "saifu", situation: "help", jp: "財布をなくしました", kana: "さいふをなくしました", romaji: "saifu o nakushimashita", en: "I lost my wallet", note: "Lost things are very often handed in. Ask at the nearest kouban or the station's lost-and-found." },
  { id: "eigo", situation: "help", jp: "英語を話せますか", kana: "えいごをはなせますか", romaji: "eigo o hanasemasu ka", en: "Do you speak English?", note: "Start with sumimasen. If the answer is sukoshi, that means a little." },
];
