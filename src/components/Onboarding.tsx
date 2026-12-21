import { useState } from 'react';
import { DEFAULT_SUPPORT, EQUIPMENT_OPTIONS, SUPPORT_OPTIONS } from '../data/exercises';
import { gymPatch } from '../data/gymItems';
import { gymSummary } from '../lib/myGym';
import MyGymSheet from './MyGymSheet';
import { SAFETY_NOTICE } from '../lib/safety';
import { loadLimitText, overLoadLimit, parseLoads } from '../lib/units';
import type { Equipment, Experience, Goal, GymItemId, Profile, SupportEquipment, Unit } from '../types';

interface Props {
  onComplete: (profile: Profile) => void;
}

const GOALS: { value: Goal; label: string; blurb: string }[] = [
  { value: 'Build Muscle', label: 'Build muscle', blurb: 'Moderate reps' },
  { value: 'Lose Fat', label: 'Lose fat', blurb: 'Higher reps' },
  { value: 'Get Stronger', label: 'Get stronger', blurb: 'Heavy compounds' },
  { value: 'General Fitness', label: 'General fitness', blurb: 'Balanced' },
];

const EXPERIENCES: { value: Experience; label: string; blurb: string }[] = [
  { value: 'Beginner', label: 'Beginner', blurb: 'New to lifting or returning after a break' },
  { value: 'Intermediate', label: 'Intermediate', blurb: '6+ months of consistent training' },
  { value: 'Advanced', label: 'Advanced', blurb: 'Years of structured training' },
];

export default function Onboarding({ onComplete }: Props) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<Unit>('lb');
  const [goal, setGoal] = useState<Goal>('Build Muscle');
  const [experience, setExperience] = useState<Experience>('Beginner');
  const [daysPerWeek, setDaysPerWeek] = useState(3);
  // Defaults the owner chose (#222): 45 minutes at a gym. Both stay one tap to change.
  const [sessionMinutes, setSessionMinutes] = useState<number | null>(45);
  const [equipment, setEquipment] = useState<Equipment[]>([...EQUIPMENT_OPTIONS]);
  const [support, setSupport] = useState<SupportEquipment[]>([...SUPPORT_OPTIONS]);
  const [loadsText, setLoadsText] = useState('');
  // Where they train sets the starting gear (#180). It is not stored: the saved gear says it.
  const [place, setPlace] = useState<'gym' | 'home' | null>('gym');
  // (#357) Offered once, after "At a gym": the gym's own list. Undefined until saved.
  const [gymItems, setGymItems] = useState<GymItemId[] | undefined>(undefined);
  const [gymOpen, setGymOpen] = useState(false);
  const choosePlace = (next: 'gym' | 'home') => {
    setPlace(next);
    setGymItems(undefined);
    if (next === 'gym') {
      // A gym has the full floor; the user unticks anything theirs lacks. No owned-dumbbell list.
      setEquipment([...EQUIPMENT_OPTIONS]);
      setSupport([...SUPPORT_OPTIONS]);
      setLoadsText('');
    } else {
      setEquipment(['Dumbbell']);
      setSupport(DEFAULT_SUPPORT);
    }
  };

  const toggleEquipment = (item: Equipment) => {
    setEquipment((current) =>
      current.includes(item) ? current.filter((value) => value !== item) : [...current, item],
    );
  };

  const toggleSupport = (item: SupportEquipment) => {
    setSupport((current) =>
      current.includes(item) ? current.filter((value) => value !== item) : [...current, item],
    );
  };

  // Typed in the chosen unit; converted once, here, so switching units never double-converts.
  const confirmedLoads = () => parseLoads(loadsText, unit);
  // A load above the limit blocks the plan with a message instead of being stored (#101).
  const loadsTooHeavy = equipment.includes('Dumbbell') && overLoadLimit(confirmedLoads());

  const finish = () => {
    const loads = confirmedLoads();
    onComplete({
      goal,
      experience,
      daysPerWeek,
      equipment,
      support,
      exclusions: [],
      loads: place === 'home' && equipment.includes('Dumbbell') && loads.length > 0 ? { Dumbbell: loads } : {},
      name: name.trim() || 'Athlete',
      unit,
      sessionMinutes: sessionMinutes ?? 35,
      ...(place === 'gym' && gymItems ? { gymItems } : {}),
    });
  };

  return (
    <div className="onboarding glass-scope">
      <div className="onboarding-top">
        <div className="logo">Home Strength</div>
        <div className="progress-dots" aria-label={`Step ${step + 1} of 3`}>
          {[0, 1, 2].map((index) => (
            <span key={index} className={`dot ${index <= step ? 'on' : ''}`} />
          ))}
        </div>
      </div>

      {step === 0 && (
        <section className="onboarding-step">
          <h1>Let’s make this yours.</h1>
          <p className="muted">A plan you can keep, built around the equipment you actually own.</p>

          <label className="setup-label" htmlFor="onboarding-name">
            Your first name (optional)
          </label>
          <input
            id="onboarding-name"
            className="search"
            value={name}
            maxLength={40}
            onChange={(event) => setName(event.target.value)}
            placeholder="Your first name"
            autoComplete="given-name"
          />

          <span className="setup-label">Units</span>
          <div className="unit-toggle" role="group" aria-label="Weight units">
            <button
              className={unit === 'kg' ? 'on' : ''}
              aria-pressed={unit === 'kg'}
              onClick={() => setUnit('kg')}
            >
              kg
            </button>
            <button
              className={unit === 'lb' ? 'on' : ''}
              aria-pressed={unit === 'lb'}
              onClick={() => setUnit('lb')}
            >
              lb
            </button>
          </div>

          <span className="setup-label">Your goal</span>
          <div className="option-list option-list--grid">
            {GOALS.map((option) => (
              <button
                key={option.value}
                className={`option-card ${goal === option.value ? 'selected' : ''}`}
                onClick={() => setGoal(option.value)}
                aria-pressed={goal === option.value}
              >
                <span className="option-title">{option.label}</span>
                <span className="option-blurb">{option.blurb}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="onboarding-step">
          <h1>How much training have you done?</h1>
          <p className="muted">This sets exercise volume and the most exercises a session can hold.</p>
          <div className="option-list">
            {EXPERIENCES.map((option) => (
              <button
                key={option.value}
                className={`option-card ${experience === option.value ? 'selected' : ''}`}
                onClick={() => setExperience(option.value)}
                aria-pressed={experience === option.value}
              >
                <span className="option-title">{option.label}</span>
                <span className="option-blurb">{option.blurb}</span>
              </button>
            ))}
          </div>

          <span className="setup-label">How many days per week?</span>
          <p className="muted">Pick a schedule you can actually keep. Missed days never add catch-up work.</p>
          <div className="day-picker">
            {[2, 3, 4, 5, 6].map((days) => (
              <button
                key={days}
                className={`day-chip ${daysPerWeek === days ? 'selected' : ''}`}
                onClick={() => setDaysPerWeek(days)}
                aria-pressed={daysPerWeek === days}
              >
                {days}
                <span>days</span>
              </button>
            ))}
          </div>

          <span className="setup-label">How long can you train?</span>
          <p className="muted">
            Your first plan is built for the length you pick. Pick it here, change it any time.
          </p>
          <div className="chip-wrap chip-wrap--even" role="group" aria-label="Session length">
            {[20, 30, 45, 60].map((value) => (
              <button
                key={value}
                className={`chip ${sessionMinutes === value ? 'on' : ''}`}
                aria-pressed={sessionMinutes === value}
                onClick={() => setSessionMinutes(value)}
              >
                {value} min
              </button>
            ))}
          </div>
          {sessionMinutes === null && (
            <p className="data-note" role="status">Pick a session length to continue.</p>
          )}
        </section>
      )}

      {step === 2 && (
        <section className="onboarding-step onboarding-step--equipment">
          <h1>Where do you train?</h1>
          <div className="chip-wrap" role="group" aria-label="Where do you train?">
            <button className={`chip ${place === 'gym' ? 'on' : ''}`} aria-pressed={place === 'gym'} onClick={() => choosePlace('gym')}>
              At a gym
            </button>
            <button className={`chip ${place === 'home' ? 'on' : ''}`} aria-pressed={place === 'home'} onClick={() => choosePlace('home')}>
              At home
            </button>
          </div>
          {place === null && <p className="data-note" role="status">Pick one to set up your gear.</p>}
          {place === 'gym' && (
            <p className="muted">
              {gymItems ? 'Set from your gym list. Untick anything else yours is missing.' : 'Everything a gym has is selected. Untick anything yours is missing.'}
            </p>
          )}
          {place === 'gym' && (
            <div className="settings-card onboarding-gym">
              <div className="settings-row settings-row--stack my-gym-row">
                <div className="settings-row__line">
                  <span>My gym (optional)</span>
                  <button className="text-action text-action--lime" onClick={() => setGymOpen(true)}>
                    {gymItems ? 'Edit my gym' : 'List my gym'}
                  </button>
                </div>
                <p className="settings-row__note">
                  {gymItems ? gymSummary({ gymItems }) : 'Say or tick which machines your gym has, and plans use only those.'}
                </p>
              </div>
            </div>
          )}
          {gymOpen && (
            <MyGymSheet
              profile={{ gymItems, equipment, support }}
              onSave={(items) => {
                const patch = gymPatch(items, { gymItems, equipment, support });
                setGymItems(patch.gymItems);
                setEquipment(patch.equipment);
                setSupport(patch.support);
                setGymOpen(false);
              }}
              onClose={() => setGymOpen(false)}
            />
          )}
          {place === 'home' && (
            <p className="muted">Pick what you have at home. Only gear you pick is used.</p>
          )}

          {place !== null && (
          <>
          <span className="setup-label">Equipment</span>
          <div className="chip-wrap chip-wrap--gear">
            {EQUIPMENT_OPTIONS.map((item) => (
              <button
                key={item}
                className={`chip ${equipment.includes(item) ? 'on' : ''}`}
                onClick={() => toggleEquipment(item)}
                aria-pressed={equipment.includes(item)}
              >
                {item}
              </button>
            ))}
          </div>

          {place === 'home' && equipment.includes('Dumbbell') ? (
            <>
              <label className="setup-label" htmlFor="onboarding-loads">
                Your dumbbells ({unit}, each hand) · optional
              </label>
              <input
                id="onboarding-loads"
                className="search"
                inputMode="decimal"
                value={loadsText}
                onChange={(event) => setLoadsText(event.target.value)}
                placeholder={unit === 'lb' ? 'e.g. 10, 15, 20' : 'e.g. 5, 7.5'}
              />
              <p className="muted">List the pairs you have, or skip it; you can type any weight while you train.</p>
              {loadsTooHeavy && <p className="error-text" role="alert">{loadLimitText(unit)}</p>}
            </>
          ) : null}

          <span className="setup-label">Benches, racks and bars</span>
          {place === 'home' && <p className="muted">Dumbbells never imply a bench, and barbells never imply a rack.</p>}
          <div className="chip-wrap chip-wrap--gear">
            {SUPPORT_OPTIONS.map((item) => (
              <button
                key={item}
                className={`chip ${support.includes(item) ? 'on' : ''}`}
                onClick={() => toggleSupport(item)}
                aria-pressed={support.includes(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <p className="muted">
            You can change this later. Bodyweight work is always available.
          </p>
          </>
          )}
        </section>
      )}

      <div className={`onboarding-actions${step === 2 ? ' onboarding-actions--notice' : ''}`}>
        {/* (#252) In the sticky bar, so it is on screen above Build my plan on every path and height. */}
        {step === 2 && (
          <p className="muted onboarding-safety" role="note">
            {SAFETY_NOTICE}
          </p>
        )}
        {step > 0 && (
          <button className="secondary" style={{ flex: '0 0 104px' }} onClick={() => setStep((value) => value - 1)}>
            Back
          </button>
        )}
        {step < 2 ? (
          <button
            className="primary"
            disabled={step === 1 && sessionMinutes === null}
            onClick={() => setStep((value) => value + 1)}
          >
            Continue
          </button>
        ) : (
          <button className="primary" disabled={loadsTooHeavy || place === null} onClick={finish}>
            Build my plan
          </button>
        )}
        {/* (design decision 1) Every later answer already has a default, so the first step can finish here. */}
        {step === 0 && (
          <button className="onboarding-skip" onClick={finish}>
            Skip: use 3 days, 45 min, full gym
          </button>
        )}
      </div>
    </div>
  );
}
