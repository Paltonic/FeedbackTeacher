"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { feedbackSchema, FeedbackFormData } from "@/lib/schemas/feedback";
import { submitFeedback } from "@/app/actions/submitFeedback";
import SearchableSelect from "./SearchableSelect";
import { getMasterOptions } from "@/app/actions/getMasterOptions";
import { getRatedTeachers } from "@/app/actions/getRatedTeachers";
import { teachersForClass } from "@/lib/class-teachers";
import type { MasterData } from "@/lib/master-types";
import { FORM_COPY, type FormVersion, type FormCopy } from "@/lib/questions";
import { isStaleDeployError, reloadForNewDeploy } from "@/lib/stale-deploy";

// Answers are parked here while the page reloads to a new deploy, then restored.
const DRAFT_KEY = "feedback-draft";

type Step = "personal" | "professional" | "pedagogical" | "social" | "review";

const VERSION_CARDS: { version: FormVersion; emoji: string; name: string; grades: string }[] = [
  { version: "primary", emoji: "🎒", name: "Primary", grades: "Grade 4 – 6" },
  { version: "secondary", emoji: "🎓", name: "Secondary", grades: "SMP – SMA" },
];

const stepsFor = (copy: FormCopy): { key: Step; label: string }[] => [
  { key: "personal", label: copy.personalStepLabel },
  ...copy.categories.map((c) => ({ key: c.key as Step, label: c.stepLabel })),
  { key: "review", label: copy.reviewStepLabel },
];

export default function FeedbackForm() {
  const [currentStep, setCurrentStep] = useState<Step>("personal");
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [master, setMaster] = useState<MasterData | null>(null);
  const [masterError, setMasterError] = useState(false);
  const [ratedTeachers, setRatedTeachers] = useState<string[]>([]);
  const [ratedLoading, setRatedLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  // Start screen: the student picks Primary or Secondary before seeing any question
  const [versionChosen, setVersionChosen] = useState(false);

  useEffect(() => {
    getMasterOptions()
      .then(setMaster)
      .catch((err) => {
        if (isStaleDeployError(err) && reloadForNewDeploy()) return;
        setMasterError(true);
      });
  }, []);

  // Ratings start EMPTY: students must pick every answer themselves
  const EMPTY_FORM: Partial<FeedbackFormData> = {
    formVersion: "secondary",
    name: "",
    class: "",
    teacherName: "",
    professionalSuggestion: "",
    pedagogicalSuggestion: "",
    socialSuggestion: "",
  };

  const {
    register,
    control,
    handleSubmit,
    trigger,
    setValue,
    getValues,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FeedbackFormData>({
    resolver: zodResolver(feedbackSchema),
    mode: "onTouched",
    defaultValues: EMPTY_FORM,
  });

  // Restore answers saved just before a reload to a new deploy
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      sessionStorage.removeItem(DRAFT_KEY);
      const draft = JSON.parse(raw) as { values: FeedbackFormData; step: Step; message?: string };
      reset(draft.values);
      setVersionChosen(true);
      setCurrentStep(draft.step);
      if (draft.message) setSubmitMessage(draft.message);
    } catch {
      // no draft / storage blocked — start fresh
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** This tab runs an old deploy: park the answers, reload, restore them. Returns false if it could not reload. */
  const reloadKeepingAnswers = (message?: string): boolean => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ values: getValues(), step: currentStep, message }));
    } catch {
      // storage blocked — reload anyway
    }
    return reloadForNewDeploy();
  };

  // Which version of the questions to show (Primary = SD 4–6, Secondary = SMP/SMA)
  const formVersion: FormVersion = watch("formVersion") ?? "secondary";
  const copy = FORM_COPY[formVersion];
  const STEPS = stepsFor(copy);

  // Name list: all students, or only the chosen class's students if a class is picked
  const selectedClass = watch("class");
  const studentNames = useMemo(
    () =>
      (master?.students ?? [])
        .filter((s) => !selectedClass || s.class === selectedClass)
        .map((s) => s.name),
    [master, selectedClass]
  );
  const classOf = (name: string) => master?.students.find((s) => s.name === name)?.class;

  // One response per student per teacher: hide teachers this student already rated
  const selectedName = watch("name");
  const selectedTeacher = watch("teacherName");
  const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const isRated = (t: string) => ratedTeachers.some((r) => sameName(r, t));

  useEffect(() => {
    if (!selectedName || !selectedClass) {
      setRatedTeachers([]);
      return;
    }
    let cancelled = false;
    setRatedLoading(true);
    getRatedTeachers(selectedName, selectedClass)
      .then((list) => !cancelled && setRatedTeachers(list))
      .catch((err) => {
        if (isStaleDeployError(err) && reloadKeepingAnswers()) return;
        if (!cancelled) setRatedTeachers([]); // the server still blocks duplicates on submit
      })
      .finally(() => !cancelled && setRatedLoading(false));
    return () => {
      cancelled = true;
    };
  }, [selectedName, selectedClass]);

  // Only teachers who teach the chosen class (lib/class-teachers.ts), minus the ones already rated
  const classTeachers = useMemo(
    () => teachersForClass(selectedClass).filter((t) => (master?.teachers ?? []).some((m) => sameName(m, t))),
    [master, selectedClass]
  );
  const availableTeachers = useMemo(
    () => classTeachers.filter((t) => !isRated(t)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [classTeachers, ratedTeachers]
  );
  const allTeachersRated =
    !!master && !!selectedName && !!selectedClass && !ratedLoading && classTeachers.length > 0 && availableTeachers.length === 0;

  // If the chosen teacher is already rated or doesn't teach this class, clear it
  useEffect(() => {
    if (!master) return; // lists not loaded yet (e.g. right after restoring a draft)
    if (selectedTeacher && (isRated(selectedTeacher) || !classTeachers.some((t) => sameName(t, selectedTeacher))))
      setValue("teacherName", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [master, ratedTeachers, selectedTeacher, classTeachers]);

  const loadingPlaceholder = masterError ? "Failed to load list — please refresh" : "Loading…";

  const nextStep = async () => {
    const fieldsToValidate = getFieldsForStep(currentStep);
    const isValid = await trigger(fieldsToValidate);
    if (!isValid) return;

    const currentIndex = STEPS.findIndex((s) => s.key === currentStep);
    if (currentIndex < STEPS.length - 1) {
      setCurrentStep(STEPS[currentIndex + 1].key);
    }
  };

  const prevStep = () => {
    const currentIndex = STEPS.findIndex((s) => s.key === currentStep);
    if (currentIndex > 0) {
      setCurrentStep(STEPS[currentIndex - 1].key);
    }
  };

  const getFieldsForStep = (step: Step): (keyof FeedbackFormData)[] => {
    switch (step) {
      case "personal": return ["name", "class", "teacherName"];
      case "professional": return ["professional1", "professional2", "professional3", "professional4", "professional5", "professional6"];
      case "pedagogical": return ["pedagogical1", "pedagogical2", "pedagogical3", "pedagogical4", "pedagogical5", "pedagogical6"];
      case "social": return ["social1", "social2", "social3", "social4", "social5", "social6", "social7"];
      default: return [];
    }
  };

  const onSubmit = async (data: FeedbackFormData) => {
    setSubmitMessage(null);
    let result: Awaited<ReturnType<typeof submitFeedback>>;
    try {
      result = await submitFeedback(data);
    } catch (err) {
      if (isStaleDeployError(err)) {
        const reloading = reloadKeepingAnswers(
          "ℹ️ The website was just updated, so the page reloaded. Your answers are still here — please press Submit again."
        );
        setSubmitMessage(
          reloading
            ? "⏳ The website was just updated. Reloading… your answers will be kept."
            : "❌ The website was just updated. Please refresh the page (your answers may need to be filled in again)."
        );
        return;
      }
      setSubmitMessage("❌ Connection problem — your feedback was NOT sent. Please check your internet and press Submit again.");
      return;
    }
    if (result.success) {
      setRatedTeachers((list) => [...list, data.teacherName]);
      setSubmitted(true);
      setSubmitMessage(`✅ Thank you! Your feedback for ${data.teacherName} has been submitted.`);
    } else if (result.duplicate) {
      setRatedTeachers((list) => [...list, data.teacherName]);
      setSubmitted(true); // nothing more to do for this teacher
      setSubmitMessage(`❌ ${result.error}`);
    } else {
      setSubmitMessage(`❌ ${result.error ?? "Something went wrong. Please try again."}`);
    }
  };

  // Same student, next teacher: keep name + class, clear the rest
  const rateAnotherTeacher = () => {
    reset({ ...EMPTY_FORM, formVersion: getValues("formVersion"), name: getValues("name"), class: getValues("class") });
    setSubmitted(false);
    setSubmitMessage(null);
    setCurrentStep("personal");
  };

  const currentStepIndex = STEPS.findIndex((s) => s.key === currentStep);

  const chooseVersion = (v: FormVersion) => {
    setValue("formVersion", v);
    setCurrentStep("personal");
    setVersionChosen(true);
  };

  return (
    <div className="nakamura-form-container">
      {/* CSS VANILLA DISISIPKAN DI SINI */}
      <style>{`
        .nakamura-form-container {
          max-width: 800px;
          margin: 2rem auto;
          padding: 2.5rem;
          background-color: #ffffff;
          border-radius: 16px;
          box-shadow: 0 10px 30px rgba(10, 114, 181, 0.08);
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          color: #1e293b;
          border-top: 6px solid #0a72b5;
        }

        /* Stepper */
        .stepper {
          display: flex;
          justify-content: space-between;
          margin-bottom: 3rem;
          position: relative;
        }
        .step-item {
          display: flex;
          flex-direction: column;
          align-items: center;
          flex: 1;
          z-index: 2;
        }
        .step-circle {
          width: 40px;
          height: 40px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: bold;
          font-size: 0.9rem;
          background-color: #e2e8f0;
          color: #64748b;
          transition: all 0.3s ease;
          border: 3px solid #ffffff;
          box-shadow: 0 0 0 2px #e2e8f0;
        }
        .step-circle.active {
          background-color: #d9232d;
          color: #ffffff;
          box-shadow: 0 0 0 2px #d9232d;
          transform: scale(1.1);
        }
        .step-circle.completed {
          background-color: #2ba6df;
          color: #ffffff;
          box-shadow: 0 0 0 2px #2ba6df;
        }
        .step-label {
          font-size: 0.75rem;
          margin-top: 0.5rem;
          color: #64748b;
          font-weight: 600;
          text-align: center;
        }
        .step-label.active {
          color: #d9232d;
        }

        /* Typography */
        .section-title {
          font-size: 1.75rem;
          font-weight: 700;
          color: #0a72b5;
          margin-bottom: 0.5rem;
        }
        .section-subtitle {
          font-size: 0.9rem;
          color: #64748b;
          margin-bottom: 1.5rem;
        }

        /* Form Groups */
        .form-group {
          margin-bottom: 1.5rem;
        }
        .form-label {
          display: block;
          font-weight: 600;
          margin-bottom: 0.5rem;
          color: #334155;
          font-size: 0.95rem;
        }
        .form-input, .form-textarea {
          width: 100%;
          padding: 0.75rem 1rem;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          font-size: 1rem;
          color: #1e293b;
          background-color: #f8fafc;
          transition: all 0.2s ease;
          outline: none;
          box-sizing: border-box;
        }
        .form-input:focus, .form-textarea:focus {
          border-color: #0a72b5;
          background-color: #ffffff;
          box-shadow: 0 0 0 3px rgba(10, 114, 181, 0.15);
        }
        .form-textarea {
          resize: vertical;
          min-height: 100px;
        }
        /* Searchable dropdown (SearchableSelect) */
        .ss-root { position: relative; }
        .ss-control { position: relative; }
        .ss-input { padding-right: 4.25rem !important; cursor: pointer; }
        .ss-input:focus { cursor: text; }
        .ss-invalid .ss-input { border-color: #d9232d; }
        .ss-disabled .ss-input { cursor: not-allowed; opacity: 0.6; }
        .ss-caret {
          position: absolute; right: 1rem; top: 50%; transform: translateY(-50%);
          font-size: 0.65rem; color: #64748b; pointer-events: none;
        }
        .ss-clear {
          position: absolute; right: 2.25rem; top: 50%; transform: translateY(-50%);
          width: 24px; height: 24px; border: none; border-radius: 50%;
          background: transparent; color: #94a3b8; font-size: 1.1rem; line-height: 1;
          cursor: pointer;
        }
        .ss-clear:hover { background: #e2e8f0; color: #475569; }
        .ss-list {
          position: absolute; z-index: 30; left: 0; right: 0; top: calc(100% + 4px);
          max-height: 260px; overflow-y: auto; margin: 0; padding: 0.25rem; list-style: none;
          background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px;
          box-shadow: 0 10px 25px rgba(15, 23, 42, 0.12);
        }
        .ss-option { padding: 0.6rem 0.75rem; border-radius: 6px; cursor: pointer; color: #1e293b; }
        .ss-active { background-color: rgba(10, 114, 181, 0.08); }
        .ss-selected { font-weight: 600; color: #0a72b5; }
        .ss-empty { padding: 0.6rem 0.75rem; color: #94a3b8; font-style: italic; font-size: 0.9rem; }
        .ss-mark { background: #fde68a; color: inherit; padding: 0; border-radius: 2px; }

        .rated-note {
          margin: 0.5rem 0 0;
          font-size: 0.85rem;
          color: #166534;
          background: #dcfce7;
          border: 1px solid #bbf7d0;
          border-radius: 8px;
          padding: 0.5rem 0.75rem;
        }
        .all-done {
          margin-left: auto;
          align-self: center;
          font-weight: 600;
          color: #166534;
        }

        .error-text {
          color: #d9232d;
          font-size: 0.85rem;
          margin-top: 0.25rem;
          font-weight: 500;
        }

        /* Questions */
        .question-block {
          margin-bottom: 1.5rem;
          padding-bottom: 1.5rem;
          border-bottom: 1px solid #e2e8f0;
        }
        .question-text {
          font-weight: 500;
          margin-bottom: 0.75rem;
          color: #1e293b;
          line-height: 1.5;
        }
        .radio-group {
          display: flex;
          gap: 1.5rem;
          flex-wrap: wrap;
        }
        .radio-label {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          cursor: pointer;
          font-size: 0.95rem;
          color: #475569;
        }
        .radio-input {
          width: 18px;
          height: 18px;
          accent-color: #0a72b5;
          cursor: pointer;
        }

        /* Buttons */
        .button-group {
          display: flex;
          justify-content: space-between;
          margin-top: 2.5rem;
          padding-top: 1.5rem;
          border-top: 1px solid #e2e8f0;
        }
        .btn {
          padding: 0.75rem 1.5rem;
          border-radius: 8px;
          font-weight: 600;
          font-size: 1rem;
          cursor: pointer;
          transition: all 0.2s ease;
          border: none;
          font-family: inherit;
        }
        .btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .btn-prev {
          background-color: #e2e8f0;
          color: #475569;
        }
        .btn-prev:hover:not(:disabled) {
          background-color: #cbd5e1;
        }
        .btn-next {
          background-color: #0a72b5;
          color: #ffffff;
          margin-left: auto;
        }
        .btn-next:hover:not(:disabled) {
          background-color: #085a91;
        }
        .btn-submit {
          background-color: #d9232d;
          color: #ffffff;
          margin-left: auto;
        }
        .btn-submit:hover:not(:disabled) {
          background-color: #b51a22;
        }

        /* Alerts */
        .alert {
          padding: 1rem;
          border-radius: 8px;
          margin-top: 1.5rem;
          font-weight: 500;
        }
        .alert-success {
          background-color: #dcfce7;
          color: #166534;
          border: 1px solid #bbf7d0;
        }
        /* Start screen */
        .chooser { text-align: center; padding: 1rem 0 0.5rem; }
        .chooser-title { font-size: 1.9rem; font-weight: 800; color: #0a72b5; margin: 0 0 0.4rem; }
        .chooser-subtitle { color: #64748b; margin: 0 0 2rem; font-size: 1.05rem; }
        .chooser-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 1.5rem;
        }
        .chooser-card {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.5rem;
          padding: 2.25rem 1.5rem;
          border: 3px solid transparent;
          border-radius: 20px;
          cursor: pointer;
          font-family: inherit;
          color: #ffffff;
          box-shadow: 0 8px 0 rgba(0, 0, 0, 0.15), 0 14px 24px rgba(10, 114, 181, 0.18);
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        .chooser-primary { background: linear-gradient(160deg, #fbbf24, #f97316); }
        .chooser-secondary { background: linear-gradient(160deg, #38bdf8, #0a72b5); }
        .chooser-card:hover, .chooser-card:focus-visible {
          transform: translateY(-6px) scale(1.03);
          border-color: #ffffff;
          outline: none;
        }
        .chooser-card:active {
          transform: translateY(4px);
          box-shadow: 0 2px 0 rgba(0, 0, 0, 0.15), 0 6px 12px rgba(10, 114, 181, 0.18);
        }
        .chooser-emoji { font-size: 4rem; line-height: 1; }
        .chooser-name { font-size: 1.7rem; font-weight: 800; letter-spacing: 0.02em; }
        .chooser-grades { font-size: 1.05rem; opacity: 0.95; }
        .chooser-go {
          margin-top: 0.75rem;
          padding: 0.45rem 1.2rem;
          background: rgba(255, 255, 255, 0.25);
          border-radius: 999px;
          font-weight: 700;
        }

        /* Bar above the stepper once a version is chosen */
        .version-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          margin-bottom: 1.25rem;
        }
        .version-badge {
          padding: 0.35rem 0.9rem;
          border-radius: 999px;
          font-weight: 700;
          font-size: 0.9rem;
          color: #ffffff;
        }
        .badge-primary { background: #f97316; }
        .badge-secondary { background: #0a72b5; }
        .version-change {
          background: none;
          border: none;
          color: #0a72b5;
          font-weight: 600;
          cursor: pointer;
          font-size: 0.9rem;
        }
        .version-change:hover { text-decoration: underline; }
        .form-intro {
          margin: -0.5rem 0 1.5rem;
          padding: 0.9rem 1.1rem;
          background-color: #eff6ff;
          border-radius: 8px;
          color: #0a72b5;
          font-size: 1.05rem;
        }
        .alert-error {
          background-color: #fee2e2;
          color: #991b1b;
          border: 1px solid #fecaca;
        }
      `}</style>
      {!versionChosen ? (
        /* ---------- Start screen: two big boxes ---------- */
        <div className="chooser">
          <h2 className="chooser-title">Who are you?</h2>
          <p className="chooser-subtitle">Choose your school level to start.</p>
          <div className="chooser-grid">
            {VERSION_CARDS.map((card) => (
              <button
                key={card.version}
                type="button"
                className={`chooser-card chooser-${card.version}`}
                onClick={() => chooseVersion(card.version)}
              >
                <span className="chooser-emoji" aria-hidden="true">{card.emoji}</span>
                <span className="chooser-name">{card.name}</span>
                <span className="chooser-grades">{card.grades}</span>
                <span className="chooser-go">Start ▶</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
      <>
      <div className="version-bar">
        <span className={`version-badge badge-${formVersion}`}>{copy.versionLabel}</span>
        {!submitted && currentStep === "personal" && (
          <button type="button" className="version-change" onClick={() => setVersionChosen(false)}>
            ↺ Change
          </button>
        )}
      </div>
      {copy.intro && <p className="form-intro">{copy.intro}</p>}

      {/* Stepper */}
      <div className="stepper">
        {STEPS.map((step, index) => {
          const isActive = currentStep === step.key;
          const isCompleted = index < currentStepIndex;
          
          return (
            <div key={step.key} className="step-item">
              <div className={`step-circle ${isActive ? "active" : ""} ${isCompleted ? "completed" : ""}`}>
                {index + 1}
              </div>
              <span className={`step-label ${isActive ? "active" : ""}`}>
                {step.label}
              </span>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleSubmit(onSubmit)}>
        {/* Step 1: Personal Info */}
        {currentStep === "personal" && (
          <section>
            <h2 className="section-title">Personal Information</h2>
            <p className="section-subtitle">Please fill in your details below.</p>
            
            <div className="form-group">
              <label className="form-label">Name *</label>
              <Controller
                name="name"
                control={control}
                render={({ field }) => (
                  <SearchableSelect
                    options={studentNames}
                    value={field.value ?? ""}
                    onChange={(name) => {
                      field.onChange(name);
                      // Fill in the student's class automatically
                      const cls = name ? classOf(name) : undefined;
                      if (cls) setValue("class", cls, { shouldValidate: true });
                    }}
                    onBlur={field.onBlur}
                    disabled={!master}
                    disabledPlaceholder={loadingPlaceholder}
                    placeholder="Type to search your name"
                    emptyText="Name not found"
                    invalid={!!errors.name}
                  />
                )}
              />
              {errors.name && <p className="error-text">{errors.name.message}</p>}
            </div>

            <div className="form-group">
              <label className="form-label">Class *</label>
              <Controller
                name="class"
                control={control}
                render={({ field }) => (
                  <SearchableSelect
                    options={master?.classes ?? []}
                    value={field.value ?? ""}
                    onChange={(cls) => {
                      field.onChange(cls);
                      // Clear the name if it doesn't belong to the newly chosen class
                      const name = getValues("name");
                      if (cls && name && classOf(name) !== cls) setValue("name", "");
                    }}
                    onBlur={field.onBlur}
                    disabled={!master}
                    disabledPlaceholder={loadingPlaceholder}
                    placeholder="Filled in automatically from your name"
                    emptyText="Class not found"
                    invalid={!!errors.class}
                  />
                )}
              />
              {errors.class && <p className="error-text">{errors.class.message}</p>}
            </div>

            <div className="form-group">
              <label className="form-label">Teacher Name *</label>
              <Controller
                name="teacherName"
                control={control}
                render={({ field }) => (
                  <SearchableSelect
                    options={availableTeachers}
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    disabled={!master || !selectedClass || ratedLoading || allTeachersRated}
                    disabledPlaceholder={
                      !master
                        ? loadingPlaceholder
                        : !selectedClass
                          ? "Choose your name first"
                          : ratedLoading
                            ? "Checking…"
                            : "You have rated all your teachers 🎉"
                    }
                    placeholder="Type to search your teacher's name"
                    emptyText="Teacher not found"
                    invalid={!!errors.teacherName}
                  />
                )}
              />
              {errors.teacherName && <p className="error-text">{errors.teacherName.message}</p>}
              {selectedClass && classTeachers.length > 0 && (
                <p className="rated-note">
                  Only teachers who teach {selectedClass} are shown ({classTeachers.length} teachers).
                </p>
              )}
              {ratedTeachers.length > 0 && (
                <p className="rated-note">
                  ✓ Already submitted for: <b>{ratedTeachers.join(", ")}</b> — each teacher can be rated only once.
                </p>
              )}
            </div>
          </section>
        )}

        {/* Steps 2–4: one step per category, texts come from lib/questions.ts */}
        {copy.categories.map(
          (cat) =>
            currentStep === cat.key && (
              <section key={cat.key}>
                <h2 className="section-title">{cat.title}</h2>
                <p className="section-subtitle">{copy.scaleHint}</p>

                {cat.questions.map((q) => (
                  <RatingQuestion
                    key={q.id}
                    question={q.text}
                    name={q.id as keyof FeedbackFormData}
                    control={control}
                    options={copy.ratingOptions}
                    error={errors[q.id as keyof FeedbackFormData]}
                  />
                ))}

                <div className="form-group">
                  <label className="form-label">{cat.suggestion.label}</label>
                  <textarea
                    {...register(`${cat.key}Suggestion` as keyof FeedbackFormData)}
                    className="form-textarea"
                    placeholder={cat.suggestion.placeholder}
                  />
                </div>
              </section>
            )
        )}

        {/* Step 5: Review & Submit */}
        {currentStep === "review" && (
          <section>
            <h2 className="section-title">{copy.reviewTitle}</h2>
            <p className="section-subtitle">Please make sure all your answers are correct before submitting.</p>
            <div style={{ padding: '1.5rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <p style={{ color: '#64748b', margin: 0 }}>
                {copy.reviewText}
              </p>
            </div>
          </section>
        )}

        {/* Navigation Buttons */}
        <div className="button-group">
          <button
            type="button"
            onClick={prevStep}
            disabled={currentStep === "personal" || submitted}
            className="btn btn-prev"
          >
            Previous
          </button>

          {submitted ? (
            availableTeachers.length > 0 ? (
              <button type="button" onClick={rateAnotherTeacher} className="btn btn-next">
                Rate Another Teacher
              </button>
            ) : (
              <span className="all-done">All your teachers rated — thank you! 🎉</span>
            )
          ) : currentStep !== "review" ? (
            <button
              type="button"
              onClick={nextStep}
              className="btn btn-next"
              disabled={currentStep === "personal" && (ratedLoading || allTeachersRated)}
            >
              Next
            </button>
          ) : (
            <button type="submit" disabled={isSubmitting} className="btn btn-submit">
              {isSubmitting ? copy.submittingText : copy.submitText}
            </button>
          )}
        </div>

        {/* Messages */}
        {submitMessage && (
          <div className={`alert ${submitMessage.includes("✅") ? "alert-success" : "alert-error"}`}>
            {submitMessage}
          </div>
        )}
      </form>
      </>
      )}
    </div>
  );
}

// Helper Component for Rating Questions
function RatingQuestion({ question, name, control, options, error }: { question: string; name: keyof FeedbackFormData; control: any; options: FormCopy["ratingOptions"]; error?: any; }) {
  return (
    <div className="question-block">
      <p className="question-text">{question}</p>
      <Controller
        name={name}
        control={control}
        render={({ field }) => (
          <div className="radio-group">
            {options.map((opt) => (
              <label key={opt.value} className="radio-label">
                <input
                  type="radio"
                  value={opt.value}
                  checked={field.value === opt.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  className="radio-input"
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        )}
      />
      {error && <p className="error-text">{error.message}</p>}
    </div>
  );
}