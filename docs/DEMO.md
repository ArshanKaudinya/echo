# Demo

A 4-minute walkthrough for judges, on https://echo-pi-eight.vercel.app, with two devices:

- **Laptop (teacher),** screen shared. Chrome has two windows: a normal window signed in as the teacher, and a private window for the sign-in page.
- **Phone (student),** mirrored or held up to the camera. It starts signed out, with a chat open (WhatsApp, Telegram or email to yourself) that the laptop can send a link to.

## Before the clock starts

1. **Teacher (laptop, normal window):** sign in as Teacher, "Mrs Sharma". Create a class: name "Class 12", subject "Chemistry". Record and share the backup lecture there with the script below. Open **Record** once so Chrome asks for microphone permission now, not during the demo. Stay signed in: signing out loses the classes. Leave the window on `/teach` (**Your classes**, one card).
2. **Laptop, private window:** open https://echo-pi-eight.vercel.app. This is the sign-in page the judges see first.
3. **Phone:** clear Echo's site data so it is signed out, and open the chat with the laptop.

## The 4 minutes

| Time | Who | Do | Say |
| --- | --- | --- | --- |
| 0:00 | Laptop, private window | The sign-in page: tagline and **How it works**. | "Echo turns every class into something a student can replay and question. The teacher records; students replay any line and ask." |
| 0:15 | Teacher | Switch to the teacher window: **Your classes**. Tap **New class** → name "Class 11", subject "Chemistry" → **Create class**. The class page shows the code and "No students yet". | "A teacher creates a class in two fields." |
| 0:30 | Teacher | Tap **Share invite link**. Pick the chat in the share sheet, or, where there is none, the toast says "Invite link copied." and you paste it into the chat. | "Students join with a link or the 6-character code. No accounts, no app store." |
| 0:45 | Teacher | **Record** → topic "Chemical equilibrium" → tap the record button. Speak the script for about 50 seconds. Lines appear under **Live transcript** as each 30-second part is transcribed. | "Echo records in 30-second parts and transcribes each one while the class goes on." |
| 1:40 | Teacher | Tap stop. "Making the transcript…", then the review card. Tap **Share with Class 11**, then **View lecture**. | "The teacher checks the transcript and shares it. Students see nothing until then." |
| 1:50 | Teacher | On the lecture, ⋯ → **Rename** → "Le Chatelier's principle" → **Save**. | "Titles, sharing and drafts stay in the teacher's hands: rename, unshare or discard from here." |
| 2:00 | Phone | Tap the link in the chat. Echo opens on sign-in, because the phone is signed out. Sign in as Student, "Aarav". Echo opens **Join your class** with the code filled in and **Join** focused. Tap **Join**. The toast says "Joined Class 11." and the class opens, with the lecture marked **New**. | "The link survives sign-in: one tap, a name, and the student is in the class." |
| 2:25 | Phone | Open the lecture and press play. The highlighted line follows the audio. Tap the line about pressure → **Ask about this**. Type "Why does it shift towards ammonia?" and tap **Ask**. | "Students replay the class as a notebook. Any line can be questioned, and Echo knows which line you mean." |
| 2:45 | Phone | The answer appears with the line it came from. Tap **Hear it from class**. | "The answer comes only from this teacher's lecture, and it plays the teacher saying it." |
| 2:55 | Phone | Tap **Still unclear**. The toast says it was added to the class doubts anonymously. | "If it still doesn't make sense, it goes to the class doubts without a name." |
| 3:05 | Teacher | Reload the lecture page. Show **Where students got stuck**, **Most-asked moments** ("Asked once") and **Class doubts, by votes**. Tick **Taken up in class**. | "The teacher sees where the class got stuck, as counts, never names, and ticks off what they covered." |
| 3:25 | Both | **Teacher:** class switcher → **Class 12** → **Show code**. **Phone:** back to the class, class switcher → **Join a class**, type the code shown on the laptop, **Join**. Class 12 opens. | "A student can be in every class they take." |
| 3:45 | Phone | Tap **My doubts**, then switch the class in the header to **Class 11**: still on My doubts, and the doubt reads **Taken up in class**. Tap **Echo** at the top left: **Your classes**, with both classes. | "The student knows the teacher took it up, and every class is one tap from home." |

If there is time: in **Settings**, set the app language to **हिंदी** and **Answers to my doubts** to **Hinglish**, then ask **Give me an example** on any line.

### Lecture script (about 50 seconds)

Speak naturally and say the named terms clearly.

> "Today we'll do chemical equilibrium. Jab reaction equilibrium pe hota hai, forward aur backward reaction ki speed barabar ho jaati hai. Le Chatelier's principle kehta hai ki agar hum system ko disturb karein, toh equilibrium us change ko kam karne ki direction mein shift hota hai. Example lete hain Haber process ka: nitrogen aur hydrogen milke ammonia banate hain. Agar hum pressure badhate hain, toh equilibrium us side jaata hai jahan gas ke moles kam hain, yaani ammonia ki side. Aur kyunki ye reaction exothermic hai, temperature badhane se equilibrium reactants ki side shift hota hai. So remember: the system always opposes the change."

## If something goes wrong

| Problem | What you see | Fallback |
| --- | --- | --- |
| `DEEPGRAM_API_KEY` missing | The record screen shows "Speech-to-text key not set". Parts save their audio but no lines appear. The mic in the ask bar says to type instead. | Switch to the backup lecture (below). Type questions. |
| `GEMINI_API_KEY` missing | **Share** fails with "Embeddings key not set (GEMINI_API_KEY)… It stays a draft." Asking shows "Embeddings key not set… Echo can't answer until it is added." | Fix the key and redeploy before the demo; there is no way round it live. |
| Gemini busy or rate-limited | "Echo couldn't answer just now. Please ask again." | Ask again after a few seconds. |
| The answer says the lecture doesn't cover it | No cited line; **Hear it from class** plays the line you asked about. | Ask about a line you actually taught. |
| Network drops while recording | Parts show as still sending. After 4 failures on one part, **Finish without the last part(s)** appears. | Keep talking; parts wait in the browser and resend. Tap Finish if needed and share. |
| The teacher's chart is empty | The page was rendered before the question. | Reload the lecture page. |
| Live recording fails | | Carry on with the invite link. After the student joins Class 11 (2:00), do the 3:25 step (Show code for Class 12, the student joins it) and continue from 2:25 in the backup lecture. |
| The link doesn't reach the phone | | Tap **Show code** on the class page. On the phone, open Echo, sign in as a student and type the code on **Join your class**. |
| The phone was already signed in with a stale cookie | Sign-in opens without the code. | Sign in, then type the code from **Show code**. |

The status banner on sign-in and teacher screens names anything that isn't configured; students never see it. `/api/health` shows the same.

## Pre-demo checklist

- [ ] `https://echo-pi-eight.vercel.app/api/health` returns `"ok": true` (database, storage, speech-to-text, language model, embeddings, session secret).
- [ ] In the last 10 minutes, in a throwaway private window, sign in as a student, join Class 12, ask one question in the backup lecture and get an answer, to confirm Gemini isn't rate-limited. Close that window.
- [ ] Don't rehearse sharing more than a few times on the demo teacher: publishing is limited to 10 per teacher per hour.
- [ ] Backup lecture: recorded and shared in Class 12 with the same script.
- [ ] Laptop: microphone permission granted; keep the record screen in front while recording.
- [ ] Phone: volume up, screen-lock delay long enough.
- [ ] Laptop: the teacher window on **Your classes**, and a private window on the sign-in page.
- [ ] Phone: Echo's site data cleared, so the invite link goes through sign-in; the chat with the laptop open.
- [ ] Both devices on working connections, with a hotspot ready.
