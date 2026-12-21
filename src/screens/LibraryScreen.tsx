import { useMemo, useState } from 'react';
import { EXERCISES, MUSCLE_GROUPS } from '../data/exercises';
import type { ExercisePreference, MuscleGroup, Profile } from '../types';
import { PREF_LABEL, conflictChanges, conflicts, exclusionChange, preferenceChange, resetChange, type ProfileChange } from '../lib/preferences';
import { ConfirmChange } from './Sheets';
import Photo from '../components/ui/Photo';
import Sheet from '../components/ui/Sheet';
import Demo from '../components/ui/Demo';
import { BackIcon, ChevronIcon } from '../components/ui/Icons';
import { exercisePhoto, exerciseFrames, exerciseVideo } from '../lib/media';

interface Props {
  profile: Profile;
  onSave: (patch: Partial<Profile>) => void;
  onBack: () => void;
}

const NONE: Record<string, ExercisePreference> = {};
const WITH_PHOTOS = EXERCISES.filter((exercise) => exercisePhoto(exercise.id)).length;

/** Written instructions as steps, split only at sentence ends: the text itself is never rewritten. */
function instructionSteps(text: string): string[] {
  return text.split(/(?<=[.!?])\s+(?=[A-Z])/).map((step) => step.trim()).filter(Boolean);
}

export default function LibraryScreen({ profile, onSave, onBack }: Props) {
  const { exclusions } = profile;
  const preferences = profile.preferences ?? NONE;
  const prefCount = Object.keys(preferences).length;
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | 'All' | 'Saved'>('All');
  const [openId, setOpenId] = useState<string | null>(null);
  // Every change is previewed here first; cancelling discards it untouched.
  const [pending, setPending] = useState<ProfileChange | null>(null);
  const conflicted = conflicts(profile);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXERCISES.filter((exercise) => {
      const matchesQuery =
        !q ||
        exercise.name.toLowerCase().includes(q) ||
        exercise.muscles.some((item) => item.toLowerCase().includes(q));
      const matchesMuscle =
        muscle === 'All' ||
        (muscle === 'Saved'
          ? exclusions.includes(exercise.id) || preferences[exercise.id] !== undefined
          : exercise.muscles.includes(muscle));
      return matchesQuery && matchesMuscle;
    });
  }, [query, muscle, exclusions, preferences]);

  return (
    <div className="screen no-tabs">
      <div className="train-bar" style={{ gridTemplateColumns: '44px 1fr 44px' }}>
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          <BackIcon />
        </button>
        <h1>Exercises</h1>
        <span />
      </div>

      <p className="page-sub" style={{ margin: '4px 4px 0' }}>
        {EXERCISES.length} in your plan. {WITH_PHOTOS} have photos so far.
        {conflicted.length > 0 ? ` ${conflicted.length} to review.` : ''}
      </p>

      {prefCount > 0 && (
        <button
          className="secondary"
          style={{ marginTop: 10 }}
          onClick={() => setPending(resetChange(profile))}
        >
          Reset preferences
        </button>
      )}

      <label className="sr-only" htmlFor="exercise-search">
        Search exercises
      </label>
      <input
        id="exercise-search"
        className="search"
        type="search"
        placeholder="Search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      <div className="chip-row" role="group" aria-label="Filter by muscle group">
        <button className={`chip ${muscle === 'All' ? 'on' : ''}`} aria-pressed={muscle === 'All'} onClick={() => setMuscle('All')}>
          All
        </button>
        <button
          className={`chip ${muscle === 'Saved' ? 'on' : ''}`}
          aria-pressed={muscle === 'Saved'}
          onClick={() => setMuscle('Saved')}
        >
          Marked by you
        </button>
        {MUSCLE_GROUPS.map((item) => (
          <button
            key={item}
            className={`chip ${muscle === item ? 'on' : ''}`}
            aria-pressed={muscle === item}
            onClick={() => setMuscle(item)}
          >
            {item}
          </button>
        ))}
      </div>

      {filtered.length === 0 && <p className="note-card">No exercises match those filters.</p>}

      <div>
        {filtered.map((exercise) => {
          const excluded = exclusions.includes(exercise.id);
          const pref = preferences[exercise.id];
          const open = openId === exercise.id;
          const ask = (value: ExercisePreference | null) => setPending(preferenceChange(profile, exercise, value));
          const conflict = conflictChanges(profile, exercise);
          const steps = open ? instructionSteps(exercise.instructions) : [];
          return (
            <div key={exercise.id}>
              <button
                className="lib-row"
                onClick={() => setOpenId(open ? null : exercise.id)}
                aria-expanded={open}
              >
                <Photo exerciseId={exercise.id} name={exercise.name} className="row-photo" />
                <span className="row-body">
                  <strong className="row-name" style={{ opacity: excluded ? 0.55 : 1 }}>
                    {exercise.name}
                  </strong>
                  <span className="row-meta">
                    {exercise.equipment} · {exercise.muscles.join(', ')}
                    {excluded ? ' · excluded' : ''}
                    {pref ? ` · ${PREF_LABEL[pref].toLowerCase()}` : ''}
                  </span>
                </span>
                {/* Opens in place, so the arrow points down (up once open). */}
                <span className="chev" style={{ transform: open ? 'rotate(-90deg)' : 'rotate(90deg)' }}>
                  <ChevronIcon />
                </span>
              </button>

              {open && (
                <div className="lib-detail">
                  <Demo exerciseId={exercise.id} name={exercise.name} className="lib-photo" />
                  {!exerciseVideo(exercise.id) && exerciseFrames(exercise.id).length > 1 && (
                    <p className="lib-caption">Start and end position. No video for this exercise yet.</p>
                  )}
                  {steps.length > 1 ? (
                    <ol className="lib-steps">
                      {steps.map((step, index) => <li key={index}>{step}</li>)}
                    </ol>
                  ) : (
                    <p className="lib-instructions">{exercise.instructions}</p>
                  )}
                  {conflict && pref && (
                    <div className="note-card" role="status" style={{ marginTop: 14 }}>
                      Excluded and marked {PREF_LABEL[pref].toLowerCase()}. The exclusion wins until you pick one.
                      <div className="sheet-actions" style={{ marginTop: 12 }}>
                        <button
                          className="secondary"
                          onClick={() => setPending(conflict.keepExclusion)}
                        >
                          Keep exclusion
                        </button>
                        <button
                          className="secondary"
                          onClick={() => setPending(conflict.keepPreference)}
                        >
                          Keep {PREF_LABEL[pref].toLowerCase()}
                        </button>
                      </div>
                    </div>
                  )}
                  <p className="lib-pref-label">How often should we suggest it?</p>
                  <div className="segmented" role="group" aria-label={`How often to recommend ${exercise.name}`}>
                    {(['more', null, 'less'] as const).map((value) => (
                      <button
                        key={value ?? 'neutral'}
                        className={(pref ?? null) === value ? 'on' : ''}
                        aria-pressed={(pref ?? null) === value}
                        onClick={() => (pref ?? null) !== value && ask(value)}
                      >
                        {value ? PREF_LABEL[value] : 'Normal'}
                      </button>
                    ))}
                  </div>
                  <div>
                    <button
                      className={excluded ? 'primary' : 'lib-never'}
                      onClick={() => setPending(exclusionChange(profile, exercise, !excluded))}
                    >
                      {excluded ? 'Allow in workouts' : 'Never suggest this exercise'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {pending && (
        <Sheet title={pending.title} onClose={() => setPending(null)}>
          <ConfirmChange
            change={pending}
            onConfirm={(patch) => {
              onSave(patch);
              setPending(null);
            }}
            onCancel={() => setPending(null)}
          />
        </Sheet>
      )}
    </div>
  );
}
