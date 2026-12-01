// The role guides, written as short game levels. Source: the three SOPs in the main repo (version 1.1, 2026-12-01).
export type GuideRole = "writer" | "presenter" | "editor" | "designer";
export type Question = { q: string; options: string[]; right: number; why: string };
export type Guide = {
  title: string; job: string; get: string; give: string; due: string;
  rules: string[]; passes: string[]; sentBack: string[]; quiz: Question[];
};

// Views are from our content database of 4 Nov 2026. "Notice" is our own reading, not a measured cause.
export const worked = [
  { title: "How to Start a YouTube Channel and Grow to 1 Million in 2026", url: "https://www.youtube.com/watch?v=Omq4CCAW1FI", views: "88,000", notice: "The title promises one complete result. The first line asks a question the viewer already has." },
  { title: "I Became the Most Paid Video Editor at 16", url: "https://www.youtube.com/watch?v=smaltFr5nsw", views: "84,000", notice: "The first line is a number and an age: ₹1 lakh at 16. Proof comes before any teaching." },
  { title: "How to Become a Video Editor and Earn Money: Complete Roadmap", url: "https://www.youtube.com/watch?v=NoIDq0MsPJM", views: "84,000", notice: "A clear roadmap, step after step, and nothing is left half explained." },
];

const handOver = (thing: string): Question => ({
  q: `Your ${thing} is ready. How do you hand it over?`,
  options: ["Send it on WhatsApp", "Paste the link in TSB Studio and press Done", "Tell the project manager in the office"],
  right: 1, why: "If the link is not in TSB Studio, it is not handed over. Pressing Done tells the next person.",
});

export const guides: Record<GuideRole, Guide> = {
  writer: {
    title: "Script writer",
    job: "You write a script that can be shot exactly as written.",
    get: "A video with a title and a publish date.",
    give: "One Google Doc with the script. The link goes in TSB Studio.",
    due: "In time for the video to go out on its publish date. Earlier is better: three more people work after you.",
    rules: [
      "Four parts, in this order: Hook, Proof, Process, CTA.",
      "A long video runs about 12 minutes.",
      "Voiceover in Hinglish. On-screen text in English only, one message per frame.",
      "Put the source link beside every fact, price and number.",
      "Name the document: YYYY-MM-DD Title.",
      "Read it aloud once. Fix lines that are hard to say.",
    ],
    passes: ["All four parts are there, in order.", "Every number has a source link.", "The CTA asks for one thing: follow, save or comment.", "The link opens for the project manager and the presenter."],
    sentBack: ["A number or price with no source.", "A hook that explains the topic instead of giving a reason to stay.", "A Process part that stops before the last step.", "A link only you can open."],
    quiz: [
      { q: "What is the order of a script?", options: ["Intro, Topic, Summary", "Hook, Proof, Process, CTA", "CTA, Hook, Process"], right: 1, why: "Every script follows Hook, Proof, Process, CTA." },
      { q: "You write that a tool costs a certain amount a month. What goes beside it?", options: ["Nothing", "The source link", "An emoji"], right: 1, why: "Wrong facts were a real error on this channel. Every number needs its source." },
      handOver("script"),
      { q: "Your script is sent back. What do you do?", options: ["Start a new document", "Fix it in the same document and press Done again", "Wait for a call"], right: 1, why: "The note says what to fix. Same document, then Done." },
    ],
  },
  presenter: {
    title: "Presenter (shoot)",
    job: "You record the script on camera and give the editor everything in one folder.",
    get: "A script that has passed the check.",
    give: "One folder per video with all the footage. The link goes in TSB Studio.",
    due: "In time for the edit. Long videos are shot on Friday.",
    rules: [
      "Read the whole script before you record.",
      "Record every part: Hook, Proof, Process, CTA.",
      "Before you pack up, play back a part and listen to the audio.",
      "One folder per video, named YYYY-MM-DD Title. Never mix two videos.",
      "If you changed or skipped a line, write it down for the editor.",
      "Press Done only after the upload has finished.",
    ],
    passes: ["Every part of the script is recorded.", "The audio is clear.", "All files are in one folder and the editor can open it."],
    sentBack: ["Audio not checked on the day.", "Footage of several videos in one folder.", "Done pressed while files were still uploading.", "A changed line and the editor was not told."],
    quiz: [
      { q: "The shoot is over. What do you do before you pack up?", options: ["Go home, the editor will check", "Play back a part and listen to the audio", "Delete the bad takes"], right: 1, why: "A sound fault found at the edit means a retake. Found on the day, it takes two minutes." },
      { q: "You shot two videos in one session. How many folders?", options: ["One folder for the day", "One folder per video", "No folder, send the SD card"], right: 1, why: "One folder per video, so the editor never has to search." },
      { q: "You changed a line while shooting. What now?", options: ["Nothing, the editor will notice", "Write it down for the editor", "Shoot the whole video again"], right: 1, why: "The editor follows the script. Tell them what changed." },
      handOver("footage"),
    ],
  },
  editor: {
    title: "Editor",
    job: "You turn the script and the footage into a finished video that passes the review the first time.",
    get: "The script link and the footage folder link.",
    give: "A review link of the edit. The link goes in TSB Studio.",
    due: "In time for review before the publish date. Target: 1 long video and 2 to 3 Shorts a day.",
    rules: [
      "Follow the script order: Hook, Proof, Process, CTA.",
      "On-screen text: English only, one message per frame, spelling checked.",
      "No split screens. No lower thirds.",
      "Music from Epidemic Sound. Never use a clip, track or image without rights.",
      "Export at 1080p at least. Aim for 2K to 4K when the footage allows.",
      "Watch the full edit once, start to end, before you hand it over.",
    ],
    passes: ["The edit follows the script, nothing missing.", "Numbers on screen match the script.", "Spelling is right.", "The review link opens for the project manager."],
    sentBack: ["Spelling errors in on-screen text.", "Music or a clip taken from the internet with no rights.", "Two messages on screen at once, or text in Hinglish.", "Handed over without one full watch."],
    quiz: [
      { q: "Where does the music come from?", options: ["Any trending reel", "Epidemic Sound", "Another YouTube video"], right: 1, why: "The channel has an active strike warning. Only music we have the rights to." },
      { q: "A part of the footage is missing. What do you do?", options: ["Edit around it", "Tell the project manager the same day", "Wait until the due date"], right: 1, why: "Telling early saves a day. Do not hide a missing part." },
      { q: "Which on-screen text is right?", options: ["Hinglish, two lines at once", "English only, one message per frame", "Any language, as long as it is big"], right: 1, why: "English only, one message per frame." },
      handOver("edit"),
    ],
  },
  designer: {
    title: "Thumbnail",
    job: "You make the thumbnail for a video that is about to publish.",
    get: "A reminder one day before the video publishes, with the title.",
    give: "The thumbnail file. Its link goes in the Thumbnail field of the video.",
    due: "Before the publish date.",
    rules: [
      "The face must look like the real person.",
      "Text on the thumbnail is English only and short.",
      "Use full-resolution photos. Nothing dull or pixelated.",
      "Paste the link in the video. Do not send it only on chat.",
    ],
    passes: ["The face is clearly the real person.", "The text can be read on a phone.", "The link opens for the project manager."],
    sentBack: ["A blurry or stretched photo.", "Too much text.", "The file sent on chat only."],
    quiz: [
      { q: "When is the thumbnail needed?", options: ["On publish day", "One day before publishing", "A week after"], right: 1, why: "The project manager adds title and thumbnail to the unlisted video before it goes public." },
      { q: "Where does the thumbnail link go?", options: ["WhatsApp only", "The Thumbnail field of the video in TSB Studio", "An email"], right: 1, why: "One place for every link, so nothing is lost." },
    ],
  },
};

export const guideFor = (role: string): GuideRole | null =>
  role === "senior_editor" ? "editor" : role in guides ? (role as GuideRole) : null;
