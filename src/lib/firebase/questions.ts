// Curated, content-safety-approved question library (AGENTS.md compliant)
import type { QuestionCategory, QuestionTone } from "./types";
import type { SquadRegion } from "@/lib/region";

export interface CuratedQuestion {
  id: string;
  prompt: string;
  category: QuestionCategory;
  tone: QuestionTone;
  region: SquadRegion;
}

export const CURATED_QUESTIONS: CuratedQuestion[] = [
  {
    "id": "q_1",
    "prompt": "Who is most likely to order takeout while food is actively cooking in the oven?",
    "category": "food",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_2",
    "prompt": "Who is most likely to accidentally leave the movie theater with someone else's jacket?",
    "category": "everyday",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_3",
    "prompt": "Who is most likely to pack three suitcases for a weekend trip?",
    "category": "travel",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_4",
    "prompt": "Who is most likely to stay up until 4:00 AM reading random Wikipedia articles?",
    "category": "hobbies",
    "tone": "thoughtful",
    "region": "GLOBAL"
  },
  {
    "id": "q_5",
    "prompt": "Who is most likely to become utterly obsessed with a new video game and forget to text back for two days?",
    "category": "gaming",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_6",
    "prompt": "Who is most likely to cheer for whichever team has the coolest jerseys?",
    "category": "sports",
    "tone": "absurd",
    "region": "GLOBAL"
  },
  {
    "id": "q_7",
    "prompt": "Who is most likely to get completely lost in a shopping mall they have visited twenty times?",
    "category": "everyday",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_8",
    "prompt": "Who is most likely to spend an entire hour researching the best pizza place in town before ordering from the place right next door?",
    "category": "food",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_9",
    "prompt": "Who is most likely to survive a zombie apocalypse by befriending the zombies?",
    "category": "entertainment",
    "tone": "absurd",
    "region": "GLOBAL"
  },
  {
    "id": "q_10",
    "prompt": "Who takes 45 minutes just to order food at a restaurant?",
    "category": "food",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_11",
    "prompt": "Who is most likely to adopt five stray cats and name them all after breakfast foods?",
    "category": "everyday",
    "tone": "absurd",
    "region": "GLOBAL"
  },
  {
    "id": "q_12",
    "prompt": "Who is most likely to show up to a casual hangout dressed like they are walking a red carpet?",
    "category": "everyday",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_13",
    "prompt": "Who is most likely to say \"we should do this more often\" and then disappear for three weeks?",
    "category": "everyday",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_14",
    "prompt": "Who is most likely to bring a full board game collection to a 2-hour road trip?",
    "category": "hobbies",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_15",
    "prompt": "Who is most likely to accidentally reply-all to a 200-person email with a meme?",
    "category": "everyday",
    "tone": "absurd",
    "region": "GLOBAL"
  },
  {
    "id": "q_16",
    "prompt": "Who is most likely to turn a simple 5-minute errand into a 3-hour side quest?",
    "category": "everyday",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_17",
    "prompt": "Who is most likely to cry happy tears at a dog food commercial?",
    "category": "entertainment",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_18",
    "prompt": "Who is most likely to arrive at the airport 4 hours early just to relax at the gate?",
    "category": "travel",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_19",
    "prompt": "Who is most likely to forget their headphones and dramatically suffer through a silent workout?",
    "category": "sports",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_20",
    "prompt": "Who is most likely to win a trivia night purely on useless 2000s pop culture facts?",
    "category": "entertainment",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_21",
    "prompt": "Who is most likely to have 47 browser tabs open at all times and know exactly where each one is?",
    "category": "hobbies",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_22",
    "prompt": "Who is most likely to become a famous food critic just for the free desserts?",
    "category": "food",
    "tone": "absurd",
    "region": "GLOBAL"
  },
  {
    "id": "q_23",
    "prompt": "Who is most likely to spend 20 minutes creating their character in a video game before even playing?",
    "category": "gaming",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_24",
    "prompt": "Who is most likely to spontaneously book a flight because the ticket was $49?",
    "category": "travel",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_25",
    "prompt": "Who is most likely to start a new creative hobby, buy all the pro gear, and master it in a week?",
    "category": "hobbies",
    "tone": "thoughtful",
    "region": "GLOBAL"
  },
  {
    "id": "q_26",
    "prompt": "Who is most likely to narrate their own life like a nature documentary?",
    "category": "entertainment",
    "tone": "absurd",
    "region": "GLOBAL"
  },
  {
    "id": "q_27",
    "prompt": "Who is most likely to put hot sauce or extra cheese on literally every meal?",
    "category": "food",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_28",
    "prompt": "Who is most likely to yell \"let's gooo!\" after winning a casual round of mini-golf?",
    "category": "sports",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_29",
    "prompt": "Who is most likely to have a curated Spotify playlist for every hyper-specific mood?",
    "category": "entertainment",
    "tone": "thoughtful",
    "region": "GLOBAL"
  },
  {
    "id": "q_30",
    "prompt": "Who is most likely to still be awake sending memes at 2:30 AM on a Tuesday?",
    "category": "everyday",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_31",
    "prompt": "Who is most likely to befriend the barista and get free pastry upgrades?",
    "category": "food",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_32",
    "prompt": "Who is most likely to rage-quit Mario Kart and immediately demand a rematch?",
    "category": "gaming",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_33",
    "prompt": "Who is most likely to pack snacks for the entire squad before any group outing?",
    "category": "food",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_34",
    "prompt": "Who is most likely to lose their sunglasses while wearing them on top of their head?",
    "category": "everyday",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_35",
    "prompt": "Who is most likely to try cooking a gourmet 5-star recipe from TikTok and set off the smoke alarm?",
    "category": "food",
    "tone": "absurd",
    "region": "GLOBAL"
  },
  {
    "id": "q_36",
    "prompt": "Who is most likely to plan the entire group vacation down to 15-minute spreadsheet blocks?",
    "category": "travel",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_37",
    "prompt": "Who is most likely to wave back at someone who was actually waving at the person behind them?",
    "category": "everyday",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_38",
    "prompt": "Who is most likely to spoil the ending of a movie within five seconds of saying \"no spoilers\"?",
    "category": "entertainment",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_39",
    "prompt": "Who is most likely to carry a portable phone charger everywhere like a survival kit?",
    "category": "everyday",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_40",
    "prompt": "Who is most likely to try a brand-new sport and immediately buy the full pro outfit?",
    "category": "sports",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_41",
    "prompt": "Who is most likely to accidentally spend $80 at a bookstore when they only walked in to browse?",
    "category": "hobbies",
    "tone": "thoughtful",
    "region": "GLOBAL"
  },
  {
    "id": "q_42",
    "prompt": "Who is most likely to challenge a street performer to a dance-off?",
    "category": "entertainment",
    "tone": "absurd",
    "region": "GLOBAL"
  },
  {
    "id": "q_43",
    "prompt": "Who is most likely to pause a movie 12 times to look up the actors on IMDb?",
    "category": "entertainment",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_44",
    "prompt": "Who is most likely to have 10,000+ unread emails and feel zero stress about it?",
    "category": "everyday",
    "tone": "absurd",
    "region": "GLOBAL"
  },
  {
    "id": "q_45",
    "prompt": "Who is most likely to take 30 photos of their brunch before letting anyone touch their fork?",
    "category": "food",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_46",
    "prompt": "Who is most likely to get hyped up for a 6:00 AM sunrise hike and actually show up on time?",
    "category": "sports",
    "tone": "thoughtful",
    "region": "GLOBAL"
  },
  {
    "id": "q_47",
    "prompt": "Who is most likely to hoard 99 health potions in an RPG and beat the final boss without using one?",
    "category": "gaming",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_48",
    "prompt": "Who is most likely to turn a casual karaoke night into a full-blown stadium concert?",
    "category": "entertainment",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_49",
    "prompt": "Who is most likely to ask \"Wait, where are we going again?\" after already getting in the car?",
    "category": "travel",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_50",
    "prompt": "Who is most likely to start a side project at midnight and finish a working prototype by dawn?",
    "category": "hobbies",
    "tone": "thoughtful",
    "region": "GLOBAL"
  },
  {
    "id": "q_51",
    "prompt": "Who is most likely to always know the absolute best hidden-gem taco spot in any city?",
    "category": "food",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_52",
    "prompt": "Who is most likely to talk to every dog they pass on the sidewalk in a high-pitched baby voice?",
    "category": "everyday",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_53",
    "prompt": "Who is most likely to buy a souvenir magnet from every single gas station on a road trip?",
    "category": "travel",
    "tone": "absurd",
    "region": "GLOBAL"
  },
  {
    "id": "q_54",
    "prompt": "Who is most likely to watch an entire 10-episode series in one sitting without blinking?",
    "category": "entertainment",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_55",
    "prompt": "Who is most likely to show up to bowling with their own custom bowling ball and wrist guard?",
    "category": "sports",
    "tone": "absurd",
    "region": "GLOBAL"
  },
  {
    "id": "q_56",
    "prompt": "Who is most likely to forget what they walked into a room for, walk back out, and remember immediately?",
    "category": "everyday",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_57",
    "prompt": "Who is most likely to build an elaborate house in Minecraft while everyone else is fighting monsters?",
    "category": "gaming",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_58",
    "prompt": "Who is most likely to order the weirdest flavor at an ice cream shop and insist everyone try a spoonful?",
    "category": "food",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_59",
    "prompt": "Who is most likely to accidentally start a viral dance trend at a friend's birthday party?",
    "category": "entertainment",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_60",
    "prompt": "Who is most likely to keep a secret stash of emergency chocolate in their backpack?",
    "category": "food",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_61",
    "prompt": "Who is most likely to turn a simple game of Uno into the most intense championship of the year?",
    "category": "gaming",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_62",
    "prompt": "Who is most likely to bring a disposable film camera to every hangout for the \"aesthetic\"?",
    "category": "hobbies",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_63",
    "prompt": "Who is most likely to cheer loudly for the underdog team in any sports match?",
    "category": "sports",
    "tone": "lighthearted",
    "region": "GLOBAL"
  },
  {
    "id": "q_64",
    "prompt": "Who is most likely to get sidetracked watching street food videos for two hours before bed?",
    "category": "food",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_65",
    "prompt": "Who is most likely to say \"I'm 5 minutes away\" before even putting their shoes on?",
    "category": "everyday",
    "tone": "playful",
    "region": "GLOBAL"
  },
  {
    "id": "q_66",
    "prompt": "Who is most likely to send a ₹17 UPI split request the second the waiter drops the bill?",
    "category": "everyday",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_67",
    "prompt": "Who is most likely to reply '2 mins away, just reaching' while still in the shower?",
    "category": "everyday",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_68",
    "prompt": "Who is most likely to plan a Goa trip in the WhatsApp group for 3 years and cancel 2 days before?",
    "category": "travel",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_69",
    "prompt": "Who is most likely to add ₹600 of food on Swiggy at 2 AM just to get ₹40 free delivery?",
    "category": "food",
    "tone": "absurd",
    "region": "IN"
  },
  {
    "id": "q_70",
    "prompt": "Who is most likely to post a 'Humbled & honored to announce...' essay on LinkedIn for a participation certificate?",
    "category": "everyday",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_71",
    "prompt": "Who is most likely to turn into an overnight cricket selector and critique the captain from the sofa?",
    "category": "sports",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_72",
    "prompt": "Who is most likely to argue with an auto anna for 10 minutes over ₹20 and then tip ₹100 at a cafe?",
    "category": "everyday",
    "tone": "absurd",
    "region": "IN"
  },
  {
    "id": "q_73",
    "prompt": "Who is most likely to save 500 Instagram reels of weekend cafés and visit zero of them?",
    "category": "hobbies",
    "tone": "lighthearted",
    "region": "IN"
  },
  {
    "id": "q_74",
    "prompt": "Who is most likely to panic-refresh IRCTC at 9:59:58 AM for Tatkal and still get WL 47?",
    "category": "travel",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_75",
    "prompt": "Who is most likely to order 'Butter Naan & Paneer Butter Masala' even at a fancy Italian or Asian restaurant?",
    "category": "food",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_76",
    "prompt": "Who is most likely to drop a 2000s Bollywood comedy dialogue in the middle of a completely serious conversation?",
    "category": "entertainment",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_77",
    "prompt": "Who is most likely to carry extra Maggi packets and a kettle on a 2-day hill station trip?",
    "category": "travel",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_78",
    "prompt": "Who is most likely to mute the family WhatsApp group for a year and miss a cousin's wedding invite?",
    "category": "everyday",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_79",
    "prompt": "Who is most likely to ask the pani puri bhaiya for 'bhaiya thoda aur teekha' and immediately regret life?",
    "category": "food",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_80",
    "prompt": "Who is most likely to turn a casual gully cricket or badminton game into a World Cup final?",
    "category": "sports",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_81",
    "prompt": "Who is most likely to get roasted in the living room for not recognizing a distant relative at a wedding?",
    "category": "everyday",
    "tone": "lighthearted",
    "region": "IN"
  },
  {
    "id": "q_82",
    "prompt": "Who is most likely to say 'Let's catch up soon!' to an old classmate and dodge eye contact next week?",
    "category": "everyday",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_83",
    "prompt": "Who is most likely to buy a gym membership on Jan 1st, go twice for mirror selfies, and never return?",
    "category": "sports",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_84",
    "prompt": "Who is most likely to hoard 47 empty Zomato and Swiggy plastic containers in their kitchen forever?",
    "category": "food",
    "tone": "absurd",
    "region": "IN"
  },
  {
    "id": "q_85",
    "prompt": "Who is most likely to join a BGMI or Valorant lobby 'for just one quick match' and play till 3:30 AM?",
    "category": "gaming",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_86",
    "prompt": "Who is most likely to start a 45-minute debate over whether biryani needs aloo or not?",
    "category": "food",
    "tone": "absurd",
    "region": "IN"
  },
  {
    "id": "q_87",
    "prompt": "Who is most likely to demand a 'free sukha puri' even when they only ate two plates?",
    "category": "food",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_88",
    "prompt": "Who is most likely to send a 4-minute WhatsApp voice note instead of typing two sentences?",
    "category": "everyday",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_89",
    "prompt": "Who is most likely to spend 25 minutes comparing Zomato ratings before ordering plain masala dosa?",
    "category": "food",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_90",
    "prompt": "Who is most likely to pack enough homemade thepla and snacks for the entire train compartment?",
    "category": "travel",
    "tone": "lighthearted",
    "region": "IN"
  },
  {
    "id": "q_91",
    "prompt": "Who is most likely to hijack the car Bluetooth on a road trip for non-stop 2000s Bollywood karaoke?",
    "category": "entertainment",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_92",
    "prompt": "Who is most likely to suggest 'chai pe chalte hain' as the cure for every life problem?",
    "category": "food",
    "tone": "lighthearted",
    "region": "IN"
  },
  {
    "id": "q_93",
    "prompt": "Who is most likely to wait for a 10% UPI cashback notification like they just won the lottery?",
    "category": "everyday",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_94",
    "prompt": "Who is most likely to book a movie strictly for the overpriced caramel popcorn?",
    "category": "entertainment",
    "tone": "lighthearted",
    "region": "IN"
  },
  {
    "id": "q_95",
    "prompt": "Who is most likely to check flight prices to Bali at 1 AM and close the tab when they see the total?",
    "category": "travel",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_126",
    "prompt": "Who is most likely to ask the DJ at a wedding to play 'Gallan Goodiyaan' three times in a row?",
    "category": "entertainment",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_127",
    "prompt": "Who is most likely to scan 6 different QR codes at a tapri because their network has 1 bar?",
    "category": "everyday",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_128",
    "prompt": "Who is most likely to promise 'Monday se pakka diet' while holding a plate of chole bhature?",
    "category": "food",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_129",
    "prompt": "Who is most likely to miss a highway exit because they were busy arguing with Google Maps?",
    "category": "travel",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_130",
    "prompt": "Who is most likely to clap when the airplane lands in Goa even though it's a 1-hour flight?",
    "category": "travel",
    "tone": "absurd",
    "region": "IN"
  },
  {
    "id": "q_131",
    "prompt": "Who is most likely to reply 'Let's circle back' on a weekend brunch plan like it's a Monday standup?",
    "category": "everyday",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_132",
    "prompt": "Who is most likely to bring a 20,000mAh power bank, two cables, and a spare hotspot to a 2-hour coffee?",
    "category": "everyday",
    "tone": "thoughtful",
    "region": "IN"
  },
  {
    "id": "q_133",
    "prompt": "Who is most likely to eat only starters at a wedding buffet and have zero space left for main course?",
    "category": "food",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_134",
    "prompt": "Who is most likely to take 45 candid photos at Marine Drive or India Gate until their friend's arm cramps?",
    "category": "travel",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_135",
    "prompt": "Who is most likely to call 'last ball, winner takes all' after losing 5 straight games of gully cricket?",
    "category": "sports",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_136",
    "prompt": "Who is most likely to order 'less ice' in iced coffee just to feel like they beat the system?",
    "category": "food",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_137",
    "prompt": "Who is most likely to use 'Network issue aa raha hai' to exit any boring Zoom or group call?",
    "category": "everyday",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_138",
    "prompt": "Who is most likely to hoard hotel mini-shampoos and slippers like they're limited-edition collectibles?",
    "category": "travel",
    "tone": "absurd",
    "region": "IN"
  },
  {
    "id": "q_139",
    "prompt": "Who is most likely to watch IPL highlights at 2 AM even though they already watched the whole match live?",
    "category": "sports",
    "tone": "lighthearted",
    "region": "IN"
  },
  {
    "id": "q_140",
    "prompt": "Who is most likely to ask 'Bhaiya dhaniya mirchi free mein daal do' after buying ₹200 worth of avocados?",
    "category": "food",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_141",
    "prompt": "Who is most likely to accidentally send a screenshot of the chat back into the exact same group chat?",
    "category": "everyday",
    "tone": "absurd",
    "region": "IN"
  },
  {
    "id": "q_142",
    "prompt": "Who is most likely to start a podcast with the boys that ends after Episode 1?",
    "category": "hobbies",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_143",
    "prompt": "Who is most likely to treat Blinkit 10-minute delivery like an emergency service for a single packet of chips?",
    "category": "food",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_144",
    "prompt": "Who is most likely to wear a hoodie in 32-degree weather just because the outfit looks cool?",
    "category": "everyday",
    "tone": "absurd",
    "region": "IN"
  },
  {
    "id": "q_145",
    "prompt": "Who is most likely to ask for the Wi-Fi password before even saying hello when visiting a friend's house?",
    "category": "gaming",
    "tone": "playful",
    "region": "IN"
  },
  {
    "id": "q_96",
    "prompt": "Who is most likely to Venmo-request $2.50 for a shared appetizer?",
    "category": "food",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_97",
    "prompt": "Who is most likely to walk into Target for toothpaste and walk out $120 poorer?",
    "category": "everyday",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_98",
    "prompt": "Who is most likely to order an iced coffee in 20°F (-6°C) snowstorm weather?",
    "category": "food",
    "tone": "absurd",
    "region": "US"
  },
  {
    "id": "q_99",
    "prompt": "Who is most likely to ghost the group chat for three days and then drop a random meme?",
    "category": "everyday",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_100",
    "prompt": "Who is most likely to do a second lap around Costco just for the free samples?",
    "category": "food",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_101",
    "prompt": "Who is most likely to turn a Trader Joe's snack run into a full personality trait?",
    "category": "food",
    "tone": "lighthearted",
    "region": "US"
  },
  {
    "id": "q_102",
    "prompt": "Who is most likely to arrive at the airport 4 hours early 'just in case'?",
    "category": "travel",
    "tone": "thoughtful",
    "region": "US"
  },
  {
    "id": "q_103",
    "prompt": "Who is most likely to start a fantasy football league and forget to set their lineup by Week 3?",
    "category": "sports",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_104",
    "prompt": "Who is most likely to say 'we should totally hang out soon' and never check their calendar?",
    "category": "everyday",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_105",
    "prompt": "Who is most likely to spend 20 minutes picking the exact playlist before a 10-minute drive?",
    "category": "entertainment",
    "tone": "lighthearted",
    "region": "US"
  },
  {
    "id": "q_106",
    "prompt": "Who is most likely to parallel park in a tiny spot on the first try like a stunt driver?",
    "category": "everyday",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_107",
    "prompt": "Who is most likely to keep 15 half-empty water bottles and iced matcha cups in their car?",
    "category": "everyday",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_108",
    "prompt": "Who is most likely to book a national park road trip with zero campsite reservations?",
    "category": "travel",
    "tone": "absurd",
    "region": "US"
  },
  {
    "id": "q_109",
    "prompt": "Who is most likely to bring a full-size board game to a casual coffee meetup?",
    "category": "hobbies",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_110",
    "prompt": "Who is most likely to stay up watching NBA or NFL highlights instead of sleeping?",
    "category": "sports",
    "tone": "lighthearted",
    "region": "US"
  },
  {
    "id": "q_111",
    "prompt": "Who is most likely to rate every burger spot in a 30-mile radius on a spreadsheet?",
    "category": "food",
    "tone": "thoughtful",
    "region": "US"
  },
  {
    "id": "q_112",
    "prompt": "Who is most likely to rage-quit Mario Kart after getting hit by a blue shell on lap 3?",
    "category": "gaming",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_113",
    "prompt": "Who is most likely to bring a Polaroid camera to brunch?",
    "category": "hobbies",
    "tone": "lighthearted",
    "region": "US"
  },
  {
    "id": "q_114",
    "prompt": "Who is most likely to binge an entire streaming series in one rainy Sunday?",
    "category": "entertainment",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_115",
    "prompt": "Who is most likely to overpack winter layers for a sunny California weekend?",
    "category": "travel",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_116",
    "prompt": "Who is most likely to tip extra just because the barista drew a smiley face on the cup?",
    "category": "food",
    "tone": "lighthearted",
    "region": "US"
  },
  {
    "id": "q_117",
    "prompt": "Who is most likely to buy pickleball paddles after watching one highlight clip?",
    "category": "sports",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_118",
    "prompt": "Who is most likely to have 200 browser tabs open on their laptop at all times?",
    "category": "everyday",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_119",
    "prompt": "Who is most likely to insist on driving through Taco Bell at midnight?",
    "category": "food",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_120",
    "prompt": "Who is most likely to memorize every line of a Super Bowl commercial?",
    "category": "entertainment",
    "tone": "absurd",
    "region": "US"
  },
  {
    "id": "q_121",
    "prompt": "Who is most likely to turn a backyard cornhole game into a championship bracket?",
    "category": "sports",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_122",
    "prompt": "Who is most likely to forget to cancel a 7-day free streaming trial for six months?",
    "category": "everyday",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_123",
    "prompt": "Who is most likely to adopt a new craft hobby, buy all the gear, and switch hobbies next month?",
    "category": "hobbies",
    "tone": "playful",
    "region": "US"
  },
  {
    "id": "q_124",
    "prompt": "Who is most likely to check the weather app five times a day before a weekend hike?",
    "category": "travel",
    "tone": "thoughtful",
    "region": "US"
  },
  {
    "id": "q_125",
    "prompt": "Who is most likely to know all the lore of an indie video game nobody else has heard of?",
    "category": "gaming",
    "tone": "thoughtful",
    "region": "US"
  }
];

function shuffle<T>(arr: T[]): T[] {
  return [...arr].sort(() => Math.random() - 0.5);
}

/**
 * Selects daily drop questions weighted by squad region:
 * - "IN" / "US": ~70% regional (2 of 3) + ~30% GLOBAL (1 of 3)
 * - "GLOBAL": 100% GLOBAL
 */
export function selectRegionalDailyQuestions(
  region: SquadRegion = "GLOBAL",
  count = 5,
  excludeIds: string[] = []
): CuratedQuestion[] {
  const excluded = new Set(excludeIds);
  const filterPool = (pool: CuratedQuestion[]) => {
    const fresh = pool.filter((q) => !excluded.has(q.id));
    if (fresh.length >= count) {
      return shuffle(fresh);
    }
    const used = pool.filter((q) => excluded.has(q.id));
    return [...shuffle(fresh), ...shuffle(used)];
  };

  const globalPool = filterPool(CURATED_QUESTIONS.filter((q) => q.region === "GLOBAL"));
  if (region === "GLOBAL") {
    return globalPool.slice(0, count);
  }

  const regionalAll = CURATED_QUESTIONS.filter((q) => q.region === region);
  const freshRegional = regionalAll.filter((q) => !excluded.has(q.id));
  const usedRegional = regionalAll.filter((q) => excluded.has(q.id));
  const regionalPool = [...shuffle(freshRegional), ...shuffle(usedRegional)];

  const ratio = region === "IN" ? 0.85 : 0.8;
  const regionalCount = Math.min(regionalPool.length, Math.max(1, Math.round(count * ratio)));
  const globalCount = Math.max(0, count - regionalCount);

  return shuffle([
    ...regionalPool.slice(0, regionalCount),
    ...globalPool.slice(0, globalCount),
  ]);
}
