import type { Catalog } from "../catalog";

const en = {
  pageTitle: (className: string) => `Record · ${className}`,
  title: "Record a lecture",
  forClass: (classLabel: string) => `For ${classLabel}. Students only see it after you share it.`,
  keyNotSetTitle: "Speech-to-text key not set",
  keyNotSetBody: "Echo still saves your recording, but each part's transcript says “key not set” until the server has a speech-to-text key.",
  topic: "Topic",
  topicPlaceholder: "e.g. How animals get energy from food",
  topicMissing: "Add a topic before you start recording.",
  startRecording: "Start recording",
  stopRecording: "Stop recording",
  hintIdle: "Tap to start. Keep your phone or laptop near you while you teach.",
  hintRecording: "Recording… tap to stop",
  hintQuiet: "Move the phone closer",
  hintProcessing: "Making the transcript…",
  hintReview: "Check the transcript below before sharing.",
  hintDone: "Tap to record a new lecture.",
  partsSending: (count: number) => `${count} ${count === 1 ? "part" : "parts"} still sending`,
  finishWithoutMissing: "Finish without the last part(s)",
  tryAgain: "Try again",
  browserCantRecord: "This browser can't record audio. Open Echo in an up-to-date Chrome or Safari, over https.",
  microphoneBlocked:
    "Echo needs your microphone to record. Allow microphone access for this site in your browser settings, then tap Start recording again.",
  microphoneMissing: "No microphone was found on this device.",
  microphoneFailed: "Couldn't start the microphone. Close other apps using it and try again.",
  recorderUnsupported: "This browser couldn't start recording. Try an up-to-date Chrome or Safari.",
  recordingProblem: "Recording hit a problem. Tap stop to save what was recorded.",
  microphoneStopped: "The microphone stopped, perhaps because another app took it. Tap stop to save what was recorded.",
  liveTranscript: "Live transcript",
  reviewTitle: "Check the transcript, then share",
  reviewBody: (classLabel: string) =>
    `Nothing has been sent to students yet. Once you share, ${classLabel} can replay it, read the transcript and ask doubts.`,
  shareWith: (className: string) => `Share with ${className}`,
  saveDraft: "Save as draft",
  discard: "Discard",
  discardTitle: "Discard this recording?",
  discardBody: "The audio and its transcript will be deleted. Students never saw it. This can't be undone.",
  discardConfirm: "Discard recording",
  discardCancel: "Keep it",
  close: "Close",
  sharedTitle: (className: string) => `Shared with ${className}`,
  sharedBody: "Students can now replay it, read the transcript and ask doubts.",
  draftTitle: "Saved as a draft",
  draftBody: "Only you can see it. Open it from Lectures and share it when you’re ready.",
  viewLecture: "View lecture",
  recordAnother: "Record another",
  sharedToast: (className: string) => `Shared with ${className}.`,
  discardedToast: "Recording discarded.",
  resendSending: (total: number, topic: string) =>
    total === 1
      ? `1 recorded part of “${topic}” wasn't sent. Sending it now…`
      : `${total} recorded parts of “${topic}” weren't sent. Sending them now…`,
  resendSent: (sent: number, topic: string) =>
    sent === 1
      ? `Sent 1 recorded part of “${topic}” that was left over.`
      : `Sent ${sent} recorded parts of “${topic}” that were left over.`,
  resendPartlySent: (sent: number, total: number, topic: string, reason: string) =>
    `Sent ${sent} of ${total} recorded ${total === 1 ? "part" : "parts"} of “${topic}”. The rest couldn't be saved: ${reason}`,
  resendOpen: (topic: string) => `Review “${topic}”`,
};

export const recordMessages: Catalog<typeof en> = {
  en,
  hi: {
    pageTitle: (className: string) => `रिकॉर्ड · ${className}`,
    title: "लेक्चर रिकॉर्ड करें",
    forClass: (classLabel: string) => `${classLabel} के लिए। आपके शेयर करने के बाद ही छात्र इसे देख पाएँगे।`,
    keyNotSetTitle: "स्पीच-टू-टेक्स्ट की सेट नहीं है",
    keyNotSetBody:
      "Echo आपकी रिकॉर्डिंग फिर भी सेव करता है, लेकिन जब तक सर्वर पर स्पीच-टू-टेक्स्ट की नहीं है, हर हिस्से के ट्रांसक्रिप्ट में “की सेट नहीं है” लिखा रहेगा।",
    topic: "टॉपिक",
    topicPlaceholder: "जैसे, जानवर भोजन से ऊर्जा कैसे पाते हैं",
    topicMissing: "रिकॉर्डिंग शुरू करने से पहले विषय लिखें।",
    startRecording: "रिकॉर्डिंग शुरू करें",
    stopRecording: "रिकॉर्डिंग रोकें",
    hintIdle: "शुरू करने के लिए टैप करें। पढ़ाते समय फ़ोन या लैपटॉप अपने पास रखें।",
    hintRecording: "रिकॉर्डिंग हो रही है… रोकने के लिए टैप करें",
    hintQuiet: "फ़ोन को पास लाएँ",
    hintProcessing: "ट्रांसक्रिप्ट बन रहा है…",
    hintReview: "शेयर करने से पहले नीचे ट्रांसक्रिप्ट जाँच लें।",
    hintDone: "नया लेक्चर रिकॉर्ड करने के लिए टैप करें।",
    partsSending: (count: number) => count === 1 ? "1 हिस्सा अभी भेजा जा रहा है" : `${count} हिस्से अभी भेजे जा रहे हैं`,
    finishWithoutMissing: "आख़िरी हिस्सों के बिना पूरा करें",
    tryAgain: "फिर से कोशिश करें",
    browserCantRecord: "यह ब्राउज़र ऑडियो रिकॉर्ड नहीं कर सकता। Echo को https पर नए Chrome या Safari में खोलें।",
    microphoneBlocked:
      "रिकॉर्ड करने के लिए Echo को आपके माइक्रोफ़ोन की ज़रूरत है। ब्राउज़र सेटिंग्स में इस साइट के लिए माइक्रोफ़ोन की अनुमति दें, फिर से रिकॉर्डिंग शुरू करें पर टैप करें।",
    microphoneMissing: "इस डिवाइस पर कोई माइक्रोफ़ोन नहीं मिला।",
    microphoneFailed: "माइक्रोफ़ोन शुरू नहीं हो सका। इसे इस्तेमाल कर रहे दूसरे ऐप बंद करके फिर से कोशिश करें।",
    recorderUnsupported: "यह ब्राउज़र रिकॉर्डिंग शुरू नहीं कर सका। नया Chrome या Safari आज़माएँ।",
    recordingProblem: "रिकॉर्डिंग में दिक्कत आई। जितना रिकॉर्ड हुआ उसे सेव करने के लिए रोकें पर टैप करें।",
    microphoneStopped:
      "माइक्रोफ़ोन बंद हो गया, शायद किसी दूसरे ऐप ने उसे ले लिया। जितना रिकॉर्ड हुआ उसे सेव करने के लिए रोकें पर टैप करें।",
    liveTranscript: "लाइव ट्रांसक्रिप्ट",
    reviewTitle: "ट्रांसक्रिप्ट जाँचें, फिर शेयर करें",
    reviewBody: (classLabel: string) =>
      `अभी छात्रों को कुछ नहीं भेजा गया है। शेयर करने के बाद ${classLabel} इसे दोबारा सुन सकेगी, ट्रांसक्रिप्ट पढ़ सकेगी और डाउट पूछ सकेगी।`,
    shareWith: (className: string) => `${className} के साथ शेयर करें`,
    saveDraft: "ड्राफ़्ट के रूप में सेव करें",
    discard: "हटाएँ",
    discardTitle: "यह रिकॉर्डिंग हटाएँ?",
    discardBody: "ऑडियो और उसका ट्रांसक्रिप्ट मिटा दिया जाएगा। छात्रों ने इसे कभी नहीं देखा। इसे वापस नहीं लाया जा सकता।",
    discardConfirm: "रिकॉर्डिंग हटाएँ",
    discardCancel: "रहने दें",
    close: "बंद करें",
    sharedTitle: (className: string) => `${className} के साथ शेयर किया गया`,
    sharedBody: "अब छात्र इसे दोबारा सुन सकते हैं, ट्रांसक्रिप्ट पढ़ सकते हैं और डाउट पूछ सकते हैं।",
    draftTitle: "ड्राफ़्ट के रूप में सेव किया गया",
    draftBody: "इसे सिर्फ़ आप देख सकते हैं। तैयार होने पर इसे लेक्चर में खोलकर शेयर करें।",
    viewLecture: "लेक्चर देखें",
    recordAnother: "एक और रिकॉर्ड करें",
    sharedToast: (className: string) => `${className} के साथ शेयर किया गया।`,
    discardedToast: "रिकॉर्डिंग हटा दी गई।",
    resendSending: (total: number, topic: string) =>
      `“${topic}” के ${total} रिकॉर्ड किए ${total === 1 ? "हिस्सा" : "हिस्से"} नहीं भेजे गए थे। अभी भेजे जा रहे हैं…`,
    resendSent: (sent: number, topic: string) =>
      `“${topic}” के बचे हुए ${sent} रिकॉर्ड किए ${sent === 1 ? "हिस्सा" : "हिस्से"} भेज दिए गए।`,
    resendPartlySent: (sent: number, total: number, topic: string, reason: string) =>
      `“${topic}” के ${total} में से ${sent} रिकॉर्ड किए हिस्से भेजे गए। बाकी सेव नहीं हो सके: ${reason}`,
    resendOpen: (topic: string) => `“${topic}” देखें`,
  },
};
