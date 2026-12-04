# Maya exercise frames: generation order (#496)

Ranked by how often the planner picks each exercise across a sweep of generated profiles (3 splits × 6 home/gym kits × 3 levels × goals × 3 lengths; the exact total was not recorded). Krishna's own plan is saved on his phone and can't be read here. Tier 1 is every exercise with no photo that the planner actually uses, which is where his empty boxes came from.

Every frame: Maya, plain black tee and shorts, white trainers, simple home gym (grey wall, wood floor). The camera is fixed between the start and end frames. Output 850×567 as `public/exercises/<slug>/0.jpg` (start) and `1.jpg` (end).

## Tier 1: no photo, used in plans (text-only, side view unless noted)

| # | slug | start (0) | end (1) |
|---|---|---|---|
| 1 | dumbbell-lunges | standing tall, dumbbells at sides | split stance, back knee 2-3 cm off floor, front shin near vertical, torso upright |
| 2 | stiff-legged-dumbbell-deadlift | standing, dumbbells in front of thighs | hips back, flat back, soft knees, dumbbells at mid-shin |
| 3 | single-leg-glute-bridge | on back, one knee bent foot flat, other leg straight raised, hips on floor | hips up in line knee-shoulder, raised leg stays straight |
| 4 | dumbbell-seated-one-leg-calf-raise | seated on bench, dumbbell on one knee, ball of foot on plate, heel down | same, heel high on toes |
| 5 | seated-side-lateral-raise | seated on bench end, dumbbells at sides (front view) | arms out to shoulder height, slight elbow bend |
| 6 | tricep-dumbbell-kickback | hinged ~45°, one hand on bench, upper arm along torso, elbow at 90° | elbow straight, upper arm unchanged |
| 7 | incline-push-up-close-grip | hands close on bench edge, body straight, arms extended | chest near bench, elbows tucked |
| 8 | dumbbell-incline-row | chest down on 30-45° incline bench, arms hanging | dumbbells pulled to lower ribs, elbows back |
| 9 | cable-seated-lateral-raise | seated beside a low cable, handle across body at hip (front view) | arm out to shoulder height |
| 10 | seated-dumbbell-curl | seated on bench, arms straight, palms forward | dumbbells at shoulders, elbows still at sides |
| 11 | bent-over-two-dumbbell-row | hinged ~45°, flat back, dumbbells hanging | dumbbells at lower ribs |
| 12 | dead-bug | on back, arms to ceiling, hips and knees at 90° | one arm overhead and opposite leg straight just off floor, low back flat |
| 13 | one-arm-dumbbell-row | one knee and hand on bench, flat back, dumbbell hanging | dumbbell at hip, elbow back |
| 14 | one-arm-kettlebell-swings | hinged, kettlebell back between thighs, one hand (side view) | standing tall, arm straight, bell at chest height |
| 15 | lunge-pass-through | lunge, back knee near floor, kettlebell in hand on the outside | same lunge, bell passed under the front thigh to the other hand |
| 16 | standing-barbell-calf-raise | bar on upper back, heels down | same, high on toes |
| 17 | smith-machine-calf-raise | under the Smith bar, heels down on plate | high on toes |
| 18 | kettlebell-overhead-triceps-extension | standing, kettlebell overhead by the horns, arms straight | bell lowered behind head, elbows pointing up |
| 19 | dips-triceps-version | on dip bars, arms locked, body upright | elbows at ~90°, tucked, torso upright |
| 20 | lying-cable-curl | on back facing low cable, arms straight to feet direction | handle curled to shoulders, elbows still |
| 21 | ez-bar-curl | standing, EZ-bar at thighs | bar at shoulders, elbows at sides |

## Tier 2: top 10 most-used with a photo (pose ref = existing photo)

| # | slug | pose ref |
|---|---|---|
| 22 | plank | `public/exercises/plank/0.jpg`, `1.jpg` |
| 23 | goblet-squat | `public/exercises/goblet-squat/` |
| 24 | incline-dumbbell-press | `public/exercises/incline-dumbbell-press/` |
| 25 | dumbbell-shoulder-press | `public/exercises/dumbbell-shoulder-press/` |
| 26 | rear-delt-fly | `public/exercises/rear-delt-fly/` |
| 27 | nordic-curl | `public/exercises/nordic-curl/` |
| 28 | barbell-bench-press | `public/exercises/barbell-bench-press/` |
| 29 | barbell-row | `public/exercises/barbell-row/` |
| 30 | dumbbell-row | `public/exercises/dumbbell-row/` |
| — | back-squat | done (PR #497) |

## Tier 3a: remaining photos, by use (pose ref = `public/exercises/<slug>/`)

overhead-press, chin-up, push-up, deadlift, dumbbell-calf-raise, glute-bridge, russian-twist, dumbbell-floor-press, pull-up, bodyweight-lunge, lateral-raise, bodyweight-squat, hip-thrust, dumbbell-bench-press, hammer-curl, dumbbell-curl, dumbbell-pullover, romanian-deadlift, dumbbell-overhead-triceps-extension, hanging-leg-raise, dumbbell-romanian-deadlift, seated-calf-raise, cable-crunch, face-pull, skull-crusher, leg-curl, triceps-pushdown, machine-chest-press, cable-fly, dip, lat-pulldown, seated-cable-row, arnold-press, barbell-curl, cable-curl, overhead-triceps-extension, close-grip-bench, diamond-push-up, front-squat, leg-press, bulgarian-split-squat, walking-lunge, leg-extension, kettlebell-swing, kettlebell-row, kettlebell-press, good-morning, cable-kickback, step-up, standing-calf-raise, ab-wheel

## Tier 3b: no photo, not picked by the planner today (text-only)

| slug | start (0) | end (1) |
|---|---|---|
| kettlebell-goblet-squat | standing, kettlebell held at chest by the horns | deep squat, elbows inside knees, chest tall |
| one-arm-kettlebell-floor-press | on floor, upper arm on floor, bell at chest | arm extended above shoulder |
| cable-chest-press | split stance facing away from cable, handles at chest | arms extended forward |
| decline-dumbbell-flyes | on decline bench, dumbbells together over chest | arms wide, slight elbow bend, stretch at chest |
| incline-dumbbell-flyes | on incline bench, dumbbells together over chest | arms wide, slight elbow bend |
| one-arm-kettlebell-row | one hand and knee on bench, bell hanging | bell at hip |
| stiff-leg-barbell-good-morning | bar on upper back, standing | hinged to near parallel, near-straight legs, flat back |
| one-arm-long-bar-row | staggered stance hinged, one hand on end of landmine bar | bar end pulled to hip |
| kneeling-high-pulley-row | kneeling facing high cable, arms extended up-forward | handles pulled to upper chest, elbows back |
| shotgun-row | standing split stance, one arm extended to low cable, palm in | handle at hip, elbow back, palm rotated up |
| kneeling-single-arm-high-pulley-row | kneeling, one arm reaching to high cable | handle at chest, elbow back |
| cable-shoulder-press | standing between two low cables, handles at shoulders | arms pressed overhead |
| seated-cable-shoulder-press | seated on bench between low cables, handles at shoulders | arms overhead |
| cable-rear-delt-fly | standing between high cables, arms crossed in front at shoulder height | arms opened wide behind the body line |
| dumbbell-one-arm-shoulder-press | standing, one dumbbell at shoulder | arm pressed overhead |
| reverse-machine-flyes | seated chest to pad, arms forward on handles | arms opened out to sides |
| cable-one-arm-tricep-extension | facing high cable, one elbow at side bent 90° | arm straight down |
| barbell-step-ups | bar on back, one foot on box | standing on box, both feet, hips extended |
| single-leg-leg-extension | seated in machine, one leg bent behind pad | that knee straight |
| kettlebell-one-legged-deadlift | standing on one leg, bell in opposite hand | hinged, free leg back in line with torso, bell near floor |
| smith-machine-stiff-legged-deadlift | standing holding Smith bar at thighs | hinged, bar at mid-shin, flat back |
| stiff-legged-barbell-deadlift | standing, bar at thighs | hinged, near-straight legs, bar at mid-shin |
| one-legged-cable-kickback | facing low cable, ankle strap on, hands on frame | strapped leg kicked straight back |
| cable-seated-crunch | kneeling facing high cable, rope by head, torso upright | torso crunched down, elbows toward thighs |
