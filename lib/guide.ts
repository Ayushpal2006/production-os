// The role guides as short modules. Source: the three SOPs in the main repo (version 1.1, 2026-12-01). Anything the SOPs mark as not decided stays out.
export type GuideRole = "writer" | "presenter" | "editor" | "designer";
export type IconName = "flag" | "list" | "play" | "text" | "shield" | "send" | "back" | "camera" | "sound" | "folder" | "note" | "film" | "music" | "export" | "image" | "lock" | "check" | "star";
/** `good` and `bad` are lists with a tick or a cross, `steps` is numbered. */
export type Block = { h: string; text?: string; steps?: string[]; good?: string[]; bad?: string[] };
export type Check = { q: string; options: string[]; right: number; why: string };
/** `key` is saved in the database and is part of the URL: never rename one. `videos` shows the list in `worked`. */
export type Module = { key: string; title: string; hand: string; icon: IconName; blocks: Block[]; videos?: true; check: Check };
export type Guide = { title: string; job: string; modules: Module[]; work: { task: string; link: string; checklist: string[] } };

// Views are from our content database of 4 Nov 2026. "Notice" is our own reading, not a measured cause.
export const worked = [
  { title: "How to Start a YouTube Channel and Grow to 1 Million in 2026", url: "https://www.youtube.com/watch?v=Omq4CCAW1FI", views: "88,000", notice: "The title promises one complete result. The first line asks a question the viewer already has." },
  { title: "I Became the Most Paid Video Editor at 16", url: "https://www.youtube.com/watch?v=smaltFr5nsw", views: "84,000", notice: "The first line is a number and an age: ₹1 lakh at 16. Proof comes before any teaching." },
  { title: "How to Become a Video Editor and Earn Money: Complete Roadmap", url: "https://www.youtube.com/watch?v=NoIDq0MsPJM", views: "84,000", notice: "A clear roadmap, step after step, and nothing is left half explained." },
];

const videos = (check: Check): Module => ({
  key: "videos-that-worked", title: "Videos that worked", hand: "watch 30 seconds of each", icon: "play", videos: true, check,
  blocks: [{ h: "Why watch these", text: "Three of our long videos that did well. Watch the first 30 seconds of each, then read what to notice." }],
});
const parts = ["Hook: bold and unexpected. It makes the viewer stay.", "Proof: a persona, a story, a statistic or a real example.", "Process: the steps, through to the end. Nothing left half explained.", "CTA: ask for one thing. Follow, save or comment."];
const sentBack: Block = { h: "If it is sent back", text: "It is not a punishment. Read “what is wrong”, fix it and press Done again." };

export const guides: Record<GuideRole, Guide> = {
  writer: {
    title: "Script writer",
    job: "You write a script that can be shot exactly as written.",
    modules: [
      {
        key: "your-job", title: "Your job", hand: "what you get, what you give", icon: "flag",
        blocks: [
          { h: "What you do", text: "You write a script that can be shot exactly as written." },
          { h: "You get", text: "A video with a title and a publish date. Open your task in TSB Studio and note the due date." },
          { h: "You hand over", text: "One Google Doc with the script. The link goes in TSB Studio." },
          { h: "Finished by", text: "6 days before the publish date for a long video, 3 days before for a Short. These day counts are an estimate. Earlier is better: more people work after you." },
        ],
        check: { q: "What do you hand over?", options: ["One Google Doc with the full script", "A voice note with the idea", "A few points the presenter can fill in"], right: 0, why: "The script must be ready to shoot exactly as written." },
      },
      {
        key: "four-parts", title: "The four parts", hand: "hook, proof, process, cta", icon: "list",
        blocks: [
          { h: "Start with one line", text: "Write the one thing the viewer should take away. Keep it at the top of the document." },
          { h: "Then four parts, in this order", steps: parts },
          { h: "Length", text: "A long video runs about 12 minutes. A little over is fine. Do not write well past it." },
        ],
        check: { q: "What is the order of a script?", options: ["Intro, Topic, Summary", "CTA, Hook, Process, Proof", "Hook, Proof, Process, CTA", "Proof, Hook, CTA, Process"], right: 2, why: "Every script follows Hook, Proof, Process, CTA." },
      },
      videos({ q: "One video opens with “₹1 lakh at 16”. Why does that work?", options: ["It explains the topic first", "It gives proof before any teaching", "It asks the viewer to follow"], right: 1, why: "Give a reason to stay first. A hook that only explains the topic is sent back." }),
      {
        key: "words", title: "Words and screen", hand: "say it out loud once", icon: "text",
        blocks: [
          { h: "Two languages, two places", good: ["Voiceover in Hinglish.", "On-screen text in English only, one message per frame."] },
          { h: "Keep out of on-screen text", bad: ["Audience labels such as “students” or “learners”.", "Two messages in one frame.", "Hinglish."] },
          { h: "Read it aloud", text: "Read the script aloud once and fix lines that are hard to say. Not sure a line can be said naturally? Ask the presenter." },
        ],
        check: { q: "Which script follows our language rule?", options: ["Everything in English", "Everything in Hinglish", "English voiceover, Hinglish on screen", "Hinglish voiceover, English on screen"], right: 3, why: "We speak in Hinglish. The text on screen is English only, one message per frame." },
      },
      {
        key: "facts", title: "Facts and rights", hand: "no source, no number", icon: "shield",
        blocks: [
          { h: "Every number has a source", text: "Put the source link beside every fact, price and number. Wrong facts were a real error on this channel." },
          { h: "Clips, music and images", text: "If the script needs one, note it in the script. Use only what we have the rights to." },
          { h: "What we point to", text: "Do not promote the cohort. Point to our free YouTube videos instead." },
        ],
        check: { q: "You write that a tool costs a certain amount a month. What goes beside it?", options: ["The source link", "“Price may change”", "Nothing, the editor will check it"], right: 0, why: "Every fact, price and number needs its source beside it." },
      },
      {
        key: "hand-over", title: "Hand it over", hand: "link in, press done", icon: "send",
        blocks: [
          { h: "Do these in order", steps: ["Name the document YYYY-MM-DD Title, with the planned publish date.", "Check that the link opens for the project manager and the presenter.", "Paste the link in TSB Studio and press Done."] },
          { h: "Why not on chat", text: "If the link is not in TSB Studio, it is not handed over. Pressing Done tells the next person." },
        ],
        check: { q: "Your script is ready. How do you hand it over?", options: ["Send it on WhatsApp", "Tell the project manager in the office", "Paste the link in TSB Studio and press Done"], right: 2, why: "If the link is not in TSB Studio, it is not handed over." },
      },
      {
        key: "sent-back", title: "If it comes back", hand: "fix it, same document", icon: "back",
        blocks: [
          { h: "What to do", text: "It is not a punishment. Read “what is wrong”, fix it in the same document and press Done again." },
          { h: "What gets a script sent back", bad: ["A number or price with no source.", "A hook that explains the topic instead of giving a reason to stay.", "A Process part that stops before the last step.", "On-screen text in Hinglish, or two messages in one frame.", "A link only you can open."] },
          { h: "Who to ask", text: "The project manager, for anything about the script, the due date or the tool." },
        ],
        check: { q: "Your script is sent back. What do you do?", options: ["Start a new document", "Fix it in the same document and press Done again", "Wait for a call"], right: 1, why: "The note says what to fix. Same document, then Done." },
      },
    ],
    work: {
      task: "Write one script with everything you just learned. Tick each line only when it is true, then send the link.", link: "Link to the script (Google Doc)",
      checklist: ["All four parts are there, in order: Hook, Proof, Process, CTA.", "Every fact, price and number has a source link beside it.", "Voiceover is Hinglish. On-screen text is English only, one message per frame.", "No audience labels such as “students” or “learners” in on-screen text.", "Nothing promotes the cohort.", "The CTA asks for one thing: follow, save or comment.", "The link opens for others."],
    },
  },
  presenter: {
    title: "Presenter (shoot)",
    job: "You record the script on camera and give the editor everything in one folder.",
    modules: [
      {
        key: "your-job", title: "Your job", hand: "everything, in one place", icon: "flag",
        blocks: [
          { h: "What you do", text: "You record the script on camera. The editor gets everything the script asks for and needs no retake." },
          { h: "You get", text: "A script that has passed the check. A video reaches you only after Script OK." },
          { h: "You hand over", text: "One folder per video with all the footage. The link goes in TSB Studio." },
          { h: "Finished by", text: "4 days before the publish date. That day count is an estimate. Long videos are shot on Friday." },
        ],
        check: { q: "When does a video reach you?", options: ["As soon as it has a title", "When the editor asks for footage", "After its script has passed Script OK"], right: 2, why: "You always shoot from a script that has passed the check." },
      },
      {
        key: "read-then-record", title: "Read, then record", hand: "whole script first", icon: "camera",
        blocks: [
          { h: "Before you record", text: "Read the whole script. If a line is unclear, ask the writer." },
          { h: "Record every part", steps: parts },
          { h: "How you speak", text: "In Hinglish, as written." },
        ],
        check: { q: "What do you do before you record?", options: ["Read the whole script", "Read the Hook and start", "Write your own version of the lines"], right: 0, why: "Read all of it first. The script is made to be shot as written." },
      },
      videos({ q: "What comes first in “I Became the Most Paid Video Editor at 16”?", options: ["A long welcome", "The full list of steps", "A request to follow", "A number and an age"], right: 3, why: "₹1 lakh at 16 is the first line. Proof comes before any teaching." }),
      {
        key: "before-you-pack-up", title: "Before you pack up", hand: "play it back, listen", icon: "sound",
        blocks: [
          { h: "Check while you are still set up", steps: ["Play back a part of the recording.", "Listen to the audio.", "Retake any line that is unclear or missing."] },
          { h: "Why now", text: "A sound fault found at the edit means a retake. Found on the day, it is quick to fix." },
        ],
        check: { q: "The shoot is over. What do you do before you pack up?", options: ["Go home, the editor will check", "Play back a part and listen to the audio", "Delete the bad takes"], right: 1, why: "A fault found while you are still set up is quick to fix." },
      },
      {
        key: "one-folder", title: "One folder per video", hand: "never mix two videos", icon: "folder",
        blocks: [
          { h: "The rule", text: "Put all files for a video in one folder. One folder per video, also when you shoot several in one session." },
          { h: "The name", text: "YYYY-MM-DD Title, the same as the script." },
          { h: "Shorts", text: "A Short cut from a long video needs no footage. A Short that is shot gets its own folder, like a long video." },
        ],
        check: { q: "You shot two videos in one session. How many folders?", options: ["One folder per video", "One folder for the day", "No folder, hand over the SD card"], right: 0, why: "One folder per video, so the editor never has to search." },
      },
      {
        key: "note-for-editor", title: "A note for the editor", hand: "tell them what changed", icon: "note",
        blocks: [
          { h: "Write a short note", good: ["Lines you changed.", "Lines you skipped.", "The take you prefer, where there are several."] },
          { h: "Why", text: "The editor follows the script. If you do not say what changed, they cannot know." },
        ],
        check: { q: "You changed a line while shooting. What now?", options: ["Nothing, the editor will notice", "Shoot the whole video again", "Write it down for the editor"], right: 2, why: "The editor follows the script. Tell them what changed." },
      },
      {
        key: "hand-over", title: "Hand it over", hand: "upload first, then done", icon: "send",
        blocks: [
          { h: "Do these in order", steps: ["Wait until the upload has finished.", "Check that the folder link opens for the editor.", "Paste the link in TSB Studio, on the right video, and press Done."] },
          { h: "Common mistakes", bad: ["Pressing Done while files are still uploading.", "Footage of several videos in one folder.", "Audio not checked on the day.", "A changed line and the editor not told.", "Footage passed by SD card or chat only."] },
          { h: "Who to ask", text: "The project manager, for the shoot date, the script or the tool." },
        ],
        check: { q: "Half the files are still uploading. When do you press Done?", options: ["Now, the rest will follow", "After the upload has finished", "When the editor calls"], right: 1, why: "Done tells the editor that everything is there." },
      },
    ],
    work: {
      task: "Shoot one script and put everything in one folder. Tick each line only when it is true, then send the link.", link: "Link to the footage folder",
      checklist: ["Every part of the script is recorded: Hook, Proof, Process, CTA.", "I listened to the audio and it is clear.", "All files for this video are in one folder and the upload has finished.", "The note for the editor is written.", "The folder link opens for the editor."],
    },
  },
  editor: {
    title: "Editor",
    job: "You turn the script and the footage into a finished video that passes the review the first time.",
    modules: [
      {
        key: "your-job", title: "Your job", hand: "right the first time", icon: "flag",
        blocks: [
          { h: "What you do", text: "You turn the script and the footage into a finished video that passes the review the first time." },
          { h: "You get", text: "The script link and, for a long video, the footage link." },
          { h: "You hand over", text: "A review link of the edit. The link goes in TSB Studio." },
          { h: "Finished by", text: "2 days before the publish date. That day count is an estimate. Target: 1 long video and 2 to 3 Shorts a day." },
        ],
        check: { q: "What do you hand over?", options: ["The project file on a drive", "A review link in TSB Studio", "A screen recording on chat"], right: 1, why: "The project manager reviews from the link in TSB Studio." },
      },
      {
        key: "before-you-start", title: "Before you start", hand: "is everything there?", icon: "film",
        blocks: [
          { h: "Check two things", good: ["The footage is complete.", "The audio is usable."] },
          { h: "Something is wrong?", text: "Tell the project manager the same day. Do not edit around a missing part." },
        ],
        check: { q: "A part of the footage is missing. What do you do?", options: ["Edit around it", "Wait until the due date", "Fill the gap with a stock clip", "Tell the project manager the same day"], right: 3, why: "Telling early saves a day. Do not hide a missing part." },
      },
      {
        key: "follow-the-script", title: "Follow the script", hand: "hook, proof, process, cta", icon: "list",
        blocks: [
          { h: "Same order, nothing missing", steps: parts },
          { h: "Facts", text: "Any fact, price or number on screen must match the script and its source." },
          { h: "What we point to", text: "Do not promote the cohort. Point to our free YouTube videos instead." },
        ],
        check: { q: "A price on screen is different from the script. What is right?", options: ["It must match the script and its source", "Use the rounder number", "Leave the price out and say nothing"], right: 0, why: "Every number on screen must match the script and its source." },
      },
      {
        key: "on-screen", title: "Text on screen", hand: "one message per frame", icon: "text",
        blocks: [
          { h: "Always", good: ["English only.", "One message per frame.", "Spelling checked."] },
          { h: "Never", bad: ["Split screens.", "Lower thirds.", "Audience labels such as “students” or “learners”."] },
          { h: "Captions", text: "You choose the style that suits the video." },
        ],
        check: { q: "Which on-screen text is right?", options: ["Hinglish, two lines at once", "Any language, as long as it is big", "English only, one message per frame"], right: 2, why: "English only, one message per frame." },
      },
      {
        key: "music-and-rights", title: "Music and rights", hand: "only what is ours to use", icon: "music",
        blocks: [
          { h: "Where things come from", good: ["Music: Epidemic Sound. The team has it.", "B-roll: the team Drive library first."] },
          { h: "Never", bad: ["A clip, track or image we have no rights to."] },
          { h: "Why so strict", text: "The channel has an active strike warning." },
          { h: "Sound level", text: "The voice must always be clearly louder than the music." },
        ],
        check: { q: "Where does the music come from?", options: ["Epidemic Sound", "Any trending reel", "Another YouTube video"], right: 0, why: "The channel has an active strike warning. Only music we have the rights to." },
      },
      videos({ q: "What do we notice in the Complete Roadmap video?", options: ["It saves the best step for later", "It is built on split screens", "Step after step, nothing is left half explained"], right: 2, why: "The Process part goes through to the end. Keep every step in your edit." }),
      {
        key: "export", title: "Export and name it", hand: "v1, v2, final", icon: "export",
        blocks: [
          { h: "Quality", text: "Long videos at 1080p at least. Aim for 2K to 4K when the footage allows. Frame rate and bitrate are your call." },
          { h: "Length", text: "A long video runs about 12 minutes. A little over is fine. Do not go well past it." },
          { h: "File name", text: "YYYY-MM-DD Title. Add v1, v2 for review versions and FINAL for the last one." },
        ],
        check: { q: "What is the lowest export quality for a long video?", options: ["720p", "1080p", "4K"], right: 1, why: "1080p is the minimum. Aim for 2K to 4K when the footage allows." },
      },
      {
        key: "hand-over", title: "Hand it over", hand: "watch it once, all of it", icon: "send",
        blocks: [
          { h: "Do these in order", steps: ["Watch the full edit once, start to end.", "Check that the review link opens for the project manager.", "Paste the link in TSB Studio and press Done."] },
          sentBack,
          { h: "What gets an edit sent back", bad: ["Spelling errors in on-screen text.", "Music or a clip taken from the internet with no rights.", "Two messages on screen at once, or text in Hinglish.", "Handed over without one full watch.", "A review link the project manager cannot open."] },
          { h: "Upload", text: "If you upload to YouTube, always as unlisted." },
        ],
        check: { q: "The export is done. What comes before you press Done?", options: ["Ask a friend if it looks good", "Publish it on YouTube", "Check only the first minute", "Watch the full edit once, start to end"], right: 3, why: "One full watch finds the spelling and sound faults before the review does." },
      },
    ],
    work: {
      task: "Edit one video with everything you just learned. Tick each line only when it is true, then send the link.", link: "Review link of the edit",
      checklist: ["The edit follows the script: Hook, Proof, Process, CTA, nothing missing.", "On-screen text is English only, one message per frame, spelling checked.", "No split screens, no lower thirds, no audience labels.", "Every clip, music track and image is one we have the rights to.", "Numbers and prices on screen match the script.", "I watched the full edit once, start to end, and the audio is clear throughout.", "The review link opens for the project manager."],
    },
  },
  designer: {
    title: "Thumbnail",
    job: "You make the thumbnail for a video that is about to publish.",
    modules: [
      {
        key: "your-job", title: "Your job", hand: "ready before it goes live", icon: "flag",
        blocks: [
          { h: "What you do", text: "You make the thumbnail for a video that is about to publish." },
          { h: "You get", text: "A reminder one day before the video publishes, with the title." },
          { h: "You hand over", text: "The thumbnail file. Its link goes in the Thumbnail field of the video." },
          { h: "Finished by", text: "Before the publish date. The project manager adds title and thumbnail to the unlisted video before it goes public." },
        ],
        check: { q: "When is the thumbnail needed?", options: ["Before the publish date", "On the evening of publish day", "A week after"], right: 0, why: "The project manager adds title and thumbnail to the unlisted video before it goes public." },
      },
      {
        key: "face-and-text", title: "Face and text", hand: "real face, few words", icon: "image",
        blocks: [
          { h: "It passes when", good: ["The face is clearly the real person.", "The text is English only and short.", "The text can be read on a phone.", "The photos are full resolution."] },
          { h: "It is sent back for", bad: ["A blurry or stretched photo.", "Anything dull or pixelated.", "Too much text."] },
        ],
        check: { q: "Which thumbnail passes?", options: ["A full sentence in small letters", "A stretched photo with one big word", "A sharp real face and short English text"], right: 2, why: "The face is the real person, the photo is sharp and the text can be read on a phone." },
      },
      videos({ q: "What does the title of the 1 Million video promise?", options: ["A list of tools", "One complete result", "A story about the team"], right: 1, why: "The title promises one complete result. You get the title with every reminder, so read it before you design." }),
      {
        key: "hand-over", title: "Hand it over", hand: "one place for every link", icon: "send",
        blocks: [
          { h: "Do these in order", steps: ["Check that the link opens for the project manager.", "Paste it in the Thumbnail field of the video in TSB Studio."] },
          { h: "Not only on chat", text: "One place for every link, so nothing is lost." },
        ],
        check: { q: "Where does the thumbnail link go?", options: ["WhatsApp only", "An email", "The comments of the video", "The Thumbnail field of the video in TSB Studio"], right: 3, why: "One place for every link, so nothing is lost." },
      },
    ],
    work: {
      task: "Make one thumbnail with everything you just learned. Tick each line only when it is true, then send the link.", link: "Link to the thumbnail",
      checklist: ["The face is clearly the real person.", "The text can be read on a phone.", "The link opens for the project manager."],
    },
  },
};

export const guideFor = (role: string): GuideRole | null =>
  role === "senior_editor" ? "editor" : Object.hasOwn(guides, role) ? (role as GuideRole) : null;
