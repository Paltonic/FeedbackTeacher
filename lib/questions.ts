// All form texts for BOTH versions live here. The form (app/components/FeedbackForm.tsx)
// and the results page (via CATEGORIES) both read from this file.
//
// - "secondary" = SMP/SMA. Texts are the original ones — do not edit.
// - "primary"   = SD grade 4–6. Each question is a simpler version of the
//                 secondary question with the SAME id, so answers from both
//                 versions are stored and averaged in the same fields.

export type FormVersion = "primary" | "secondary";
export const FORM_VERSIONS: FormVersion[] = ["secondary", "primary"];

export type CategoryKey = "professional" | "pedagogical" | "social";
export type Question = { id: string; text: string };
export type Category = {
  key: CategoryKey;
  title: string;
  stepLabel: string;
  suggestion: { label: string; placeholder: string };
  questions: Question[];
};

export type FormCopy = {
  versionLabel: string; // shown in the version dropdown
  intro: string | null; // short welcome text above the form
  personalStepLabel: string;
  reviewStepLabel: string;
  scaleHint: string;
  ratingOptions: { value: "1" | "2" | "3" | "4"; label: string }[];
  categories: Category[];
  reviewTitle: string;
  reviewText: string;
  submitText: string;
  submittingText: string;
};

export const FORM_COPY: Record<FormVersion, FormCopy> = {
  // ---------------------------------------------------------------- SECONDARY
  secondary: {
    versionLabel: "For Secondary (SMP–SMA)",
    intro: null,
    personalStepLabel: "Personal Info",
    reviewStepLabel: "Review",
    scaleHint: "Rating scale: 1 = Never, 2 = Rarely, 3 = Often, 4 = Always",
    ratingOptions: [
      { value: "1", label: "1 - Never" },
      { value: "2", label: "2 - Rarely" },
      { value: "3", label: "3 - Often" },
      { value: "4", label: "4 - Always" },
    ],
    categories: [
      {
        key: "professional",
        title: "Professional Competence",
        stepLabel: "Professional",
        suggestion: {
          label: "Any other suggestions related to your teacher's mastery of the subject?",
          placeholder: "Optional feedback",
        },
        questions: [
          { id: "professional1", text: "The teacher has a strong command of the subject and answers students' questions accurately." },
          { id: "professional2", text: "The teacher connects the lesson to real-life examples." },
          { id: "professional3", text: "The teacher uses learning media (books, videos, slides, apps, etc.) to support the lesson." },
          { id: "professional4", text: "The teacher shares recent or relevant information that broadens students' knowledge." },
          { id: "professional5", text: "The teacher shows enthusiasm and passion when teaching this subject." },
          { id: "professional6", text: "The way the teacher explains makes me curious and excited to learn more." },
        ],
      },
      {
        key: "pedagogical",
        title: "Pedagogical Competence",
        stepLabel: "Pedagogical",
        suggestion: {
          label: "Any other suggestions related to how your teacher teaches, gives assignments, or provides feedback?",
          placeholder: "Optional feedback",
        },
        questions: [
          { id: "pedagogical1", text: "The teacher uses a variety of teaching methods so lessons are not boring." },
          { id: "pedagogical2", text: "The teacher gives students opportunities to ask questions, share opinions, and discuss." },
          { id: "pedagogical3", text: "The teacher gives fair assessments that match the material and returns them with feedback." },
          { id: "pedagogical4", text: "The teacher helps and pays attention to students who have difficulty learning." },
          { id: "pedagogical5", text: "Learning activities in this class are fun and engaging." },
          { id: "pedagogical6", text: "I feel happy and motivated to attend this teacher's class." },
        ],
      },
      {
        key: "social",
        title: "Social Competence",
        stepLabel: "Social",
        suggestion: {
          label: "Any other suggestions related to how your teacher communicates and interacts with students?",
          placeholder: "Optional feedback",
        },
        questions: [
          { id: "social1", text: "The teacher is friendly, polite, and respectful to all students without discrimination." },
          { id: "social2", text: "The teacher communicates using polite and easy-to-understand language." },
          { id: "social3", text: "The teacher creates a comfortable, safe, and supportive classroom atmosphere." },
          { id: "social4", text: "The teacher cooperates and interacts well with students and other school members." },
          { id: "social5", text: "The teacher uses humor and a warm manner that makes the classroom atmosphere cheerful." },
          { id: "social6", text: "The teacher handles conflicts or misbehavior fairly, calmly, and without humiliating students." },
          { id: "social7", text: "The teacher encourages respect, teamwork, and tolerance among students." },
        ],
      },
    ],
    reviewTitle: "Review Your Feedback",
    reviewText: 'You have completed all sections. Click "Submit Feedback" to send your responses.',
    submitText: "Submit Feedback",
    submittingText: "Submitting...",
  },

  // ------------------------------------------------------------------ PRIMARY
  primary: {
    versionLabel: "For Primary (Grade 4–6)",
    intro: "Hi! Tell us about your teacher. There are no wrong answers. 😊",
    personalStepLabel: "About Me",
    reviewStepLabel: "Check",
    scaleHint: "Pick the face that fits best.",
    ratingOptions: [
      { value: "1", label: "😞 Never" },
      { value: "2", label: "😐 Not often" },
      { value: "3", label: "🙂 Often" },
      { value: "4", label: "😄 Always" },
    ],
    categories: [
      {
        key: "professional",
        title: "My Teacher and the Lesson",
        stepLabel: "Lesson",
        suggestion: {
          label: "Anything else about how your teacher teaches this subject? (You can skip this.)",
          placeholder: 'Example: "Please give more examples."',
        },
        questions: [
          { id: "professional1", text: "My teacher knows the lesson well. My teacher answers my questions correctly." },
          { id: "professional2", text: "My teacher gives examples from everyday life." },
          { id: "professional3", text: "My teacher uses books, videos, or pictures to help us learn." },
          { id: "professional4", text: "My teacher tells us new and interesting facts." },
          { id: "professional5", text: "My teacher looks happy and excited when teaching." },
          { id: "professional6", text: "My teacher's lessons make me want to learn more." },
        ],
      },
      {
        key: "pedagogical",
        title: "How My Teacher Teaches",
        stepLabel: "Teaching",
        suggestion: {
          label: "What would make this class better? (You can skip this.)",
          placeholder: 'Example: "More games, please."',
        },
        questions: [
          { id: "pedagogical1", text: "My teacher teaches in different ways (games, groups, videos)." },
          { id: "pedagogical2", text: "My teacher lets us ask questions and share our ideas." },
          { id: "pedagogical3", text: "My teacher's tests are fair. My teacher tells me how to do better." },
          { id: "pedagogical4", text: "My teacher helps students who find the lesson hard." },
          { id: "pedagogical5", text: "Learning in this class is fun." },
          { id: "pedagogical6", text: "I am happy to come to this teacher's class." },
        ],
      },
      {
        key: "social",
        title: "How My Teacher Treats Us",
        stepLabel: "Kindness",
        suggestion: {
          label: "Anything else about how your teacher treats you? (You can skip this.)",
          placeholder: 'Example: "My teacher is always kind."',
        },
        questions: [
          { id: "social1", text: "My teacher is kind and treats every student the same." },
          { id: "social2", text: "My teacher talks politely and clearly." },
          { id: "social3", text: "I feel safe and comfortable in this class." },
          { id: "social4", text: "My teacher gets along well with students and other teachers." },
          { id: "social5", text: "My teacher is fun and makes the class cheerful." },
          { id: "social6", text: "When students misbehave, my teacher stays calm and fair. My teacher does not embarrass them." },
          { id: "social7", text: "My teacher teaches us to respect and help each other." },
        ],
      },
    ],
    reviewTitle: "All Done? Let's Check!",
    reviewText: 'You answered everything. Press "Send My Answers" to finish.',
    submitText: "Send My Answers 🚀",
    submittingText: "Sending...",
  },
};

/** Used by the results page: always shows the original (secondary) wording. */
export const CATEGORIES: Category[] = FORM_COPY.secondary.categories;
