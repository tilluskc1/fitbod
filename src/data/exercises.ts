import type { Exercise, GymItemId, SupportEquipment } from '../types';

export const MUSCLE_GROUPS = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Quads',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Core',
] as const;

/** Primary equipment. Bodyweight is always available and not listed here. */
export const EQUIPMENT_OPTIONS = [
  'Barbell',
  'Dumbbell',
  'Machine',
  'Cable',
  'Kettlebell',
] as const;

/** Support equipment. Owning dumbbells does not imply owning a bench. */
export const SUPPORT_OPTIONS: SupportEquipment[] = [
  'Bench',
  'Rack',
  'Pull-up bar',
  'Dip bars',
  'Box',
  'Ab wheel',
];

/** Fresh onboarding assumes no support gear; a bench is never pre-ticked. */
export const DEFAULT_SUPPORT: SupportEquipment[] = [];

/** (#357) A single-stack cable move also runs on either side of a crossover. */
const CABLE: GymItemId[] = ['cable-stack', 'cable-crossover'];

export const EXERCISES: Exercise[] = [
  // Chest
  { id: 'barbell-bench-press', name: 'Barbell Bench Press', muscles: ['Chest', 'Triceps', 'Shoulders'], equipment: 'Barbell', pattern: 'horizontal_push', secondaryPatterns: ['elbow_extension'], needs: ['barbell', 'bench', 'rack'], instructions: 'Lie on a flat bench, grip the bar slightly wider than shoulder width, lower it to mid-chest, then press up until your arms are extended.' },
  { id: 'dumbbell-floor-press', name: 'Dumbbell Floor Press', muscles: ['Chest', 'Triceps', 'Shoulders'], equipment: 'Dumbbell', pattern: 'horizontal_push', secondaryPatterns: ['elbow_extension'], needs: ['dumbbell'], instructions: 'Lie on your back on the floor with a dumbbell in each hand. Lower until your upper arms touch the floor, pause, then press back up until your arms are straight.' },
  { id: 'dumbbell-bench-press', name: 'Dumbbell Bench Press', muscles: ['Chest', 'Triceps', 'Shoulders'], equipment: 'Dumbbell', pattern: 'horizontal_push', secondaryPatterns: ['elbow_extension'], needs: ['dumbbell', 'bench'], instructions: 'Lie on a flat bench holding dumbbells above your chest. Lower until your elbows are at 90°, then press the weights back up.' },
  { id: 'incline-dumbbell-press', name: 'Incline Dumbbell Press', muscles: ['Chest', 'Shoulders', 'Triceps'], equipment: 'Dumbbell', pattern: 'horizontal_push', secondaryPatterns: ['vertical_push', 'elbow_extension'], needs: ['dumbbell', 'bench'], instructions: 'Set the bench to 30–45°. Press dumbbells from chest level to full extension, keeping your upper back tight.' },
  { id: 'machine-chest-press', name: 'Machine Chest Press', muscles: ['Chest', 'Triceps'], equipment: 'Machine', pattern: 'horizontal_push', secondaryPatterns: ['elbow_extension'], needs: ['machine'], stations: ['chest-press'], instructions: 'Sit with the handles at chest height and press forward until your arms are nearly straight. Control the return.' },
  { id: 'cable-fly', name: 'Cable Fly', muscles: ['Chest'], equipment: 'Cable', pattern: 'horizontal_push', needs: ['cable'], stations: ['cable-crossover'], instructions: 'Stand between cables at chest height. Bring the handles together in front of you with a slight elbow bend, then return slowly.' },
  { id: 'push-up', name: 'Push-Up', muscles: ['Chest', 'Triceps', 'Shoulders'], equipment: 'Bodyweight', pattern: 'horizontal_push', secondaryPatterns: ['elbow_extension'], needs: [], instructions: 'Keep a straight line from head to heels. Lower your chest to just above the floor, then press back up.' },
  { id: 'dip', name: 'Chest Dip', muscles: ['Chest', 'Triceps'], equipment: 'Bodyweight', pattern: 'horizontal_push', secondaryPatterns: ['elbow_extension'], needs: ['dip-bars'], instructions: 'On parallel bars, lean slightly forward, lower until your shoulders are below your elbows, then press back up.' },

  // Back
  { id: 'deadlift', name: 'Deadlift', muscles: ['Back', 'Hamstrings', 'Glutes', 'Core'], equipment: 'Barbell', pattern: 'hinge', secondaryPatterns: [], needs: ['barbell'], instructions: 'With the bar over mid-foot, hinge at the hips, grip the bar, and stand up by driving through your legs while keeping your back flat.' },
  { id: 'barbell-row', name: 'Barbell Row', muscles: ['Back', 'Biceps'], equipment: 'Barbell', pattern: 'horizontal_pull', secondaryPatterns: ['elbow_flexion'], needs: ['barbell'], instructions: 'Hinge forward with a flat back, pull the bar to your lower ribs, squeeze your shoulder blades, then lower with control.' },
  { id: 'pull-up', name: 'Pull-Up', muscles: ['Back', 'Biceps'], equipment: 'Bodyweight', pattern: 'vertical_pull', secondaryPatterns: ['elbow_flexion'], needs: ['pull-up-bar'], instructions: 'Hang from a bar with an overhand grip, pull your chin above the bar, then lower fully under control.' },
  { id: 'lat-pulldown', name: 'Lat Pulldown', muscles: ['Back', 'Biceps'], equipment: 'Cable', pattern: 'vertical_pull', secondaryPatterns: ['elbow_flexion'], needs: ['cable'], stations: ['lat-pulldown'], instructions: 'Grip the bar wider than shoulder width, pull it to your upper chest while driving your elbows down, then return slowly.' },
  { id: 'seated-cable-row', name: 'Seated Cable Row', muscles: ['Back', 'Biceps'], equipment: 'Cable', pattern: 'horizontal_pull', secondaryPatterns: ['elbow_flexion'], needs: ['cable'], stations: ['seated-row', 'cable-stack', 'cable-crossover'], instructions: 'Sit tall, pull the handle to your navel while squeezing your shoulder blades, then extend your arms fully.' },
  { id: 'dumbbell-row', name: 'Dumbbell Row', muscles: ['Back', 'Biceps'], equipment: 'Dumbbell', pattern: 'horizontal_pull', secondaryPatterns: ['elbow_flexion'], needs: ['dumbbell'], instructions: 'Hinge forward with a flat back and a dumbbell in each hand. Pull the weights to your hips, squeeze your shoulder blades, then lower until your arms are straight.' },
  { id: 'face-pull', name: 'Face Pull', muscles: ['Back', 'Shoulders'], equipment: 'Cable', pattern: 'shoulder_horizontal_abduction', needs: ['cable'], stations: CABLE, instructions: 'Set the rope at face height, pull it toward your forehead while flaring your elbows, then return slowly.' },

  // Shoulders
  { id: 'overhead-press', name: 'Overhead Press', muscles: ['Shoulders', 'Triceps'], equipment: 'Barbell', pattern: 'vertical_push', secondaryPatterns: ['elbow_extension'], needs: ['barbell'], instructions: 'From shoulder height, press the bar overhead until your arms lock out, keeping your core braced.' },
  { id: 'dumbbell-shoulder-press', name: 'Dumbbell Shoulder Press', muscles: ['Shoulders', 'Triceps'], equipment: 'Dumbbell', pattern: 'vertical_push', secondaryPatterns: ['elbow_extension'], needs: ['dumbbell'], instructions: 'Seated or standing, press dumbbells from shoulder height to overhead, then lower with control.' },
  { id: 'lateral-raise', name: 'Lateral Raise', muscles: ['Shoulders'], equipment: 'Dumbbell', pattern: 'shoulder_abduction', needs: ['dumbbell'], instructions: 'Raise the dumbbells out to your sides until they reach shoulder height, keeping a slight bend in the elbows.' },
  { id: 'rear-delt-fly', name: 'Rear Delt Fly', muscles: ['Back', 'Shoulders'], equipment: 'Dumbbell', pattern: 'shoulder_horizontal_abduction', secondaryPatterns: [], needs: ['dumbbell'], instructions: 'Hinge forward and raise the dumbbells out to the sides, squeezing your rear delts at the top.' },
  { id: 'arnold-press', name: 'Arnold Press', muscles: ['Shoulders', 'Triceps'], equipment: 'Dumbbell', pattern: 'vertical_push', secondaryPatterns: ['elbow_extension'], needs: ['dumbbell'], instructions: 'Start with palms facing you at shoulder height, rotate outward as you press overhead, then reverse.' },

  // Biceps
  { id: 'barbell-curl', name: 'Barbell Curl', muscles: ['Biceps'], equipment: 'Barbell', pattern: 'elbow_flexion', needs: ['barbell'], instructions: 'Curl the bar from thigh level to shoulder height while keeping your elbows pinned to your sides.' },
  { id: 'dumbbell-curl', name: 'Dumbbell Curl', muscles: ['Biceps'], equipment: 'Dumbbell', pattern: 'elbow_flexion', needs: ['dumbbell'], instructions: 'Curl the dumbbells while supinating your wrists, then lower slowly to full extension.' },
  { id: 'hammer-curl', name: 'Hammer Curl', muscles: ['Biceps'], equipment: 'Dumbbell', pattern: 'elbow_flexion', needs: ['dumbbell'], instructions: 'Hold the dumbbells with a neutral grip and curl them without rotating your wrists.' },
  { id: 'cable-curl', name: 'Cable Curl', muscles: ['Biceps'], equipment: 'Cable', pattern: 'elbow_flexion', needs: ['cable'], stations: CABLE, instructions: 'Stand facing the cable and curl the bar to your shoulders, keeping constant tension.' },
  { id: 'chin-up', name: 'Chin-Up', muscles: ['Biceps', 'Back'], equipment: 'Bodyweight', pattern: 'vertical_pull', secondaryPatterns: ['elbow_flexion'], needs: ['pull-up-bar'], instructions: 'Hang with an underhand grip and pull your chin above the bar, then lower fully.' },

  // Triceps
  { id: 'triceps-pushdown', name: 'Triceps Pushdown', muscles: ['Triceps'], equipment: 'Cable', pattern: 'elbow_extension', needs: ['cable'], stations: CABLE, instructions: 'With elbows at your sides, push the bar down until your arms are straight, then return slowly.' },
  { id: 'overhead-triceps-extension', name: 'Overhead Triceps Extension', muscles: ['Triceps'], equipment: 'Cable', pattern: 'elbow_extension', needs: ['cable'], stations: CABLE, instructions: 'Hold the rope behind your head and extend your elbows fully, keeping your upper arms still.' },
  { id: 'dumbbell-overhead-triceps-extension', name: 'Dumbbell Overhead Triceps Extension', muscles: ['Triceps'], equipment: 'Dumbbell', pattern: 'elbow_extension', needs: ['dumbbell'], instructions: 'Hold one dumbbell overhead with both hands. Bend your elbows to lower it behind your head, keeping your upper arms still, then straighten your arms to lift it back up.' },
  { id: 'skull-crusher', name: 'Skull Crusher', muscles: ['Triceps'], equipment: 'Barbell', pattern: 'elbow_extension', needs: ['barbell', 'bench'], instructions: 'Lie on a bench and lower the bar toward your forehead by bending your elbows, then extend back up.' },
  { id: 'close-grip-bench', name: 'Close-Grip Bench Press', muscles: ['Triceps', 'Chest'], equipment: 'Barbell', pattern: 'horizontal_push', secondaryPatterns: ['elbow_extension'], needs: ['barbell', 'bench'], instructions: 'Bench press with a shoulder-width grip, keeping your elbows tucked to emphasize the triceps.' },
  { id: 'diamond-push-up', name: 'Diamond Push-Up', muscles: ['Triceps', 'Chest'], equipment: 'Bodyweight', pattern: 'horizontal_push', secondaryPatterns: ['elbow_extension'], needs: [], instructions: 'Place your hands close together under your chest and perform a push-up, keeping your elbows tight.' },

  // Quads
  { id: 'back-squat', name: 'Back Squat', muscles: ['Quads', 'Glutes', 'Core'], equipment: 'Barbell', pattern: 'squat', secondaryPatterns: [], needs: ['barbell', 'rack'], instructions: 'With the bar on your upper back, squat until your thighs are at least parallel, then drive up through your heels.' },
  { id: 'front-squat', name: 'Front Squat', muscles: ['Quads', 'Core'], equipment: 'Barbell', pattern: 'squat', secondaryPatterns: [], needs: ['barbell', 'rack'], instructions: 'Rest the bar on your front delts, squat with an upright torso, then stand back up.' },
  { id: 'leg-press', name: 'Leg Press', muscles: ['Quads', 'Glutes'], equipment: 'Machine', pattern: 'squat', secondaryPatterns: [], needs: ['machine'], stations: ['leg-press'], instructions: 'Press the platform away until your legs are nearly straight, then lower until your knees reach 90°.' },
  { id: 'bulgarian-split-squat', name: 'Bulgarian Split Squat', muscles: ['Quads', 'Glutes'], equipment: 'Dumbbell', pattern: 'lunge', secondaryPatterns: ['squat'], needs: ['dumbbell', 'bench'], instructions: 'With your rear foot elevated, lower your back knee toward the floor, then drive up through your front leg.' },
  { id: 'walking-lunge', name: 'Walking Lunge', muscles: ['Quads', 'Glutes', 'Hamstrings'], equipment: 'Dumbbell', pattern: 'lunge', secondaryPatterns: ['squat'], needs: ['dumbbell'], instructions: 'Step forward into a lunge, then bring your back leg through into the next step.' },
  { id: 'leg-extension', name: 'Leg Extension', muscles: ['Quads'], equipment: 'Machine', pattern: 'knee_extension', needs: ['machine'], stations: ['leg-extension'], instructions: 'Extend your knees fully against the pad, pause, then lower with control.' },
  { id: 'goblet-squat', name: 'Goblet Squat', muscles: ['Quads', 'Glutes', 'Core'], equipment: 'Dumbbell', pattern: 'squat', secondaryPatterns: [], needs: ['dumbbell'], instructions: 'Hold one dumbbell at your chest and squat between your hips, keeping your chest tall. The same movement works with a kettlebell.' },
  { id: 'kettlebell-goblet-squat', name: 'Kettlebell Goblet Squat', muscles: ['Quads', 'Glutes', 'Core'], equipment: 'Kettlebell', pattern: 'squat', secondaryPatterns: [], needs: ['kettlebell'], instructions: 'Hold a kettlebell at your chest and squat between your hips, keeping your chest tall.' },
  { id: 'dumbbell-romanian-deadlift', name: 'Dumbbell Romanian Deadlift', muscles: ['Hamstrings', 'Glutes', 'Back'], equipment: 'Dumbbell', pattern: 'hinge', secondaryPatterns: [], needs: ['dumbbell'], instructions: 'Hold a dumbbell in each hand in front of your thighs. Push your hips back with soft knees and a flat back until you feel your hamstrings stretch, then drive your hips forward to stand.' },
  { id: 'dumbbell-calf-raise', name: 'Standing Dumbbell Calf Raise', muscles: ['Calves'], equipment: 'Dumbbell', pattern: 'calf_raise', secondaryPatterns: [], needs: ['dumbbell'], instructions: 'Stand tall with a dumbbell in each hand. Rise onto the balls of your feet as high as you can, pause, then lower your heels slowly.' },
  { id: 'dumbbell-pullover', name: 'Dumbbell Pullover', muscles: ['Back', 'Chest'], equipment: 'Dumbbell', pattern: 'vertical_pull', secondaryPatterns: [], needs: ['dumbbell', 'bench'], instructions: 'Lie across a bench holding one dumbbell over your chest with both hands. With a slight bend in your elbows, lower it behind your head until you feel your lats stretch, then pull it back over your chest.' },
  { id: 'kettlebell-swing', name: 'Kettlebell Swing', muscles: ['Glutes', 'Hamstrings', 'Back'], equipment: 'Kettlebell', pattern: 'hinge', secondaryPatterns: [], needs: ['kettlebell'], instructions: 'Hinge and hike the kettlebell back between your legs, then snap your hips forward so it floats to chest height. Let it fall back into the next hinge; the arms only guide it.' },
  { id: 'kettlebell-row', name: 'Kettlebell Row', muscles: ['Back', 'Biceps'], equipment: 'Kettlebell', pattern: 'horizontal_pull', secondaryPatterns: ['elbow_flexion'], needs: ['kettlebell'], instructions: 'Hinge forward with a flat back, one hand braced on your thigh. Row the kettlebell to your hip, squeeze your shoulder blade, then lower until your arm is straight.' },
  { id: 'kettlebell-press', name: 'Kettlebell Overhead Press', muscles: ['Shoulders', 'Triceps'], equipment: 'Kettlebell', pattern: 'vertical_push', secondaryPatterns: ['elbow_extension'], needs: ['kettlebell'], instructions: 'Hold the kettlebell at your shoulder in the rack position. Brace your glutes and press it straight overhead, then lower it back to your shoulder under control.' },
  { id: 'bodyweight-squat', name: 'Bodyweight Squat', muscles: ['Quads', 'Glutes'], equipment: 'Bodyweight', pattern: 'squat', secondaryPatterns: [], needs: [], instructions: 'Stand with feet shoulder-width apart. Sit your hips back and down until your thighs are at least parallel, keeping your chest tall, then stand up.' },
  { id: 'bodyweight-lunge', name: 'Bodyweight Lunge', muscles: ['Quads', 'Glutes'], equipment: 'Bodyweight', pattern: 'lunge', secondaryPatterns: [], needs: [], instructions: 'Step forward and lower until both knees are bent to about 90 degrees, front knee over the foot. Push through the front heel to step into the next lunge.' },

  // Hamstrings
  { id: 'romanian-deadlift', name: 'Romanian Deadlift', muscles: ['Hamstrings', 'Glutes', 'Back'], equipment: 'Barbell', pattern: 'hinge', secondaryPatterns: [], needs: ['barbell'], instructions: 'With a slight knee bend, hinge at the hips and lower the bar along your legs, then drive your hips forward to stand.' },
  { id: 'leg-curl', name: 'Leg Curl', muscles: ['Hamstrings'], equipment: 'Machine', pattern: 'knee_flexion', needs: ['machine'], stations: ['leg-curl'], instructions: 'Curl the pad toward your glutes, squeezing your hamstrings, then lower slowly.' },
  { id: 'good-morning', name: 'Good Morning', muscles: ['Hamstrings', 'Glutes', 'Back'], equipment: 'Barbell', pattern: 'hinge', secondaryPatterns: [], needs: ['barbell', 'rack'], instructions: 'With the bar on your back, hinge forward until your torso is near parallel, then return.' },
  { id: 'nordic-curl', name: 'Nordic Curl', muscles: ['Hamstrings'], equipment: 'Bodyweight', pattern: 'knee_flexion', secondaryPatterns: [], needs: [], instructions: 'Kneel with your ankles anchored and lower your torso forward slowly, resisting with your hamstrings, then pull back.' },

  // Glutes
  { id: 'hip-thrust', name: 'Hip Thrust', muscles: ['Glutes', 'Hamstrings'], equipment: 'Barbell', pattern: 'hip_extension', secondaryPatterns: [], needs: ['barbell', 'bench'], instructions: 'With your upper back on a bench and the bar over your hips, thrust up until your body is straight, then lower.' },
  { id: 'glute-bridge', name: 'Glute Bridge', muscles: ['Glutes', 'Hamstrings'], equipment: 'Bodyweight', pattern: 'hip_extension', secondaryPatterns: [], needs: [], instructions: 'Lie on your back and drive your hips up, squeezing your glutes, then lower slowly.' },
  { id: 'cable-kickback', name: 'Cable Kickback', muscles: ['Glutes'], equipment: 'Cable', pattern: 'hip_extension', needs: ['cable'], stations: CABLE, instructions: 'With the ankle strap attached, kick your leg back while keeping your torso still.' },
  { id: 'step-up', name: 'Step-Up', muscles: ['Glutes', 'Quads'], equipment: 'Dumbbell', pattern: 'lunge', secondaryPatterns: ['squat'], needs: ['dumbbell', 'box'], instructions: 'Step onto a box or bench, driving through the working leg, then step down under control.' },

  // Calves
  { id: 'standing-calf-raise', name: 'Standing Calf Raise', muscles: ['Calves'], equipment: 'Machine', pattern: 'calf_raise', needs: ['machine'], stations: ['calf-raise-machine'], instructions: 'Rise onto your toes as high as possible, pause, then lower your heels below the platform.' },
  { id: 'seated-calf-raise', name: 'Seated Calf Raise', muscles: ['Calves'], equipment: 'Machine', pattern: 'calf_raise', needs: ['machine'], stations: ['calf-raise-machine'], instructions: 'With your knees bent, raise your heels against the pad, pause, then lower slowly.' },

  // Core
  { id: 'plank', name: 'Plank', muscles: ['Core'], equipment: 'Bodyweight', pattern: 'core_stability', needs: [], instructions: 'Hold a straight line from head to heels on your forearms, bracing your core.' },
  { id: 'hanging-leg-raise', name: 'Hanging Leg Raise', muscles: ['Core'], equipment: 'Bodyweight', pattern: 'core_flexion', needs: ['pull-up-bar'], instructions: 'Hang from a bar and raise your legs to hip height or higher, then lower with control.' },
  { id: 'cable-crunch', name: 'Cable Crunch', muscles: ['Core'], equipment: 'Cable', pattern: 'core_flexion', needs: ['cable'], stations: CABLE, instructions: 'Kneel facing the cable and crunch your torso down, keeping your hips fixed.' },
  { id: 'russian-twist', name: 'Russian Twist', muscles: ['Core'], equipment: 'Bodyweight', pattern: 'core_flexion', needs: [], instructions: 'Seated with your torso leaned back, rotate side to side, optionally holding a weight.' },
  { id: 'ab-wheel', name: 'Ab Wheel Rollout', muscles: ['Core'], equipment: 'Bodyweight', pattern: 'core_stability', secondaryPatterns: ['core_flexion'], needs: ['ab-wheel'], instructions: 'From your knees, roll the wheel forward while keeping your core braced, then pull back.' },


  // Chest (#472)
  { id: 'one-arm-kettlebell-floor-press', name: 'One-Arm Kettlebell Floor Press', muscles: ['Chest', 'Triceps'], equipment: 'Kettlebell', pattern: 'horizontal_push', secondaryPatterns: ['elbow_extension'], needs: ['kettlebell'], instructions: 'Lie on the floor, pressing one side at a time, lower the kettlebell to your chest, then press back up until your arms are extended.' },
  { id: 'cable-chest-press', name: 'Cable Chest Press', muscles: ['Chest', 'Shoulders', 'Triceps'], equipment: 'Cable', pattern: 'horizontal_push', secondaryPatterns: ['elbow_extension'], needs: ['cable'], stations: CABLE, instructions: 'Standing, press the handles forward from chest height until your arms are extended, then return slowly.' },
  { id: 'decline-dumbbell-flyes', name: 'Decline Dumbbell Flyes', muscles: ['Chest'], equipment: 'Dumbbell', pattern: 'horizontal_push', needs: ['dumbbell', 'bench'], instructions: 'Lie on a decline bench holding dumbbells above your chest, open your arms out with a slight elbow bend until you feel a stretch, then bring them back together.' },
  { id: 'incline-dumbbell-flyes', name: 'Incline Dumbbell Flyes', muscles: ['Chest', 'Shoulders'], equipment: 'Dumbbell', pattern: 'horizontal_push', needs: ['dumbbell', 'bench'], instructions: 'Lie on an incline bench holding dumbbells above your chest, open your arms out with a slight elbow bend until you feel a stretch, then bring them back together.' },

  // Back (#472)
  { id: 'one-arm-kettlebell-row', name: 'One-Arm Kettlebell Row', muscles: ['Back', 'Biceps'], equipment: 'Kettlebell', pattern: 'horizontal_pull', secondaryPatterns: ['elbow_flexion'], needs: ['kettlebell'], instructions: 'Set up facing the weight, pull the kettlebell to your torso one side at a time, squeezing your shoulder blades, then lower until your arm is straight.' },
  { id: 'stiff-leg-barbell-good-morning', name: 'Stiff Leg Barbell Good Morning', muscles: ['Back', 'Glutes', 'Hamstrings'], equipment: 'Barbell', pattern: 'hinge', secondaryPatterns: [], needs: ['barbell', 'rack'], instructions: 'With the bar on your back, hinge forward from the hips until your torso is near parallel, then return to standing.' },
  { id: 'one-arm-long-bar-row', name: 'One-Arm Long Bar Row', muscles: ['Back', 'Biceps'], equipment: 'Barbell', pattern: 'horizontal_pull', secondaryPatterns: ['elbow_flexion'], needs: ['barbell'], instructions: 'Hinge forward with a flat back, pull the bar to your torso one side at a time, squeezing your shoulder blades, then lower until your arm is straight.' },
  { id: 'dumbbell-incline-row', name: 'Dumbbell Incline Row', muscles: ['Back', 'Biceps', 'Shoulders'], equipment: 'Dumbbell', pattern: 'horizontal_pull', secondaryPatterns: ['elbow_flexion'], needs: ['dumbbell', 'bench'], instructions: 'Set up facing the weight, pull the dumbbells to your torso, squeezing your shoulder blades, then lower until your arm is straight.' },
  { id: 'one-arm-dumbbell-row', name: 'One-Arm Dumbbell Row', muscles: ['Back', 'Biceps', 'Shoulders'], equipment: 'Dumbbell', pattern: 'horizontal_pull', secondaryPatterns: ['elbow_flexion'], needs: ['dumbbell'], instructions: 'Set up facing the weight, pull the dumbbells to your torso one side at a time, squeezing your shoulder blades, then lower until your arm is straight.' },
  { id: 'bent-over-two-dumbbell-row', name: 'Bent Over Two-Dumbbell Row', muscles: ['Back', 'Biceps', 'Shoulders'], equipment: 'Dumbbell', pattern: 'horizontal_pull', secondaryPatterns: ['elbow_flexion'], needs: ['dumbbell'], instructions: 'Hinge forward with a flat back, pull the dumbbells to your torso, squeezing your shoulder blades, then lower until your arm is straight.' },
  { id: 'kneeling-high-pulley-row', name: 'Kneeling High Pulley Row', muscles: ['Back', 'Biceps'], equipment: 'Cable', pattern: 'horizontal_pull', secondaryPatterns: ['elbow_flexion'], needs: ['cable'], stations: CABLE, instructions: 'Kneeling at the cable, pull the handles to your torso, squeezing your shoulder blades, then lower until your arm is straight.' },
  { id: 'shotgun-row', name: 'Shotgun Row', muscles: ['Back', 'Biceps'], equipment: 'Cable', pattern: 'horizontal_pull', secondaryPatterns: ['elbow_flexion'], needs: ['cable'], stations: CABLE, instructions: 'Set up facing the weight, pull the handles to your torso, squeezing your shoulder blades, then lower until your arm is straight.' },
  { id: 'kneeling-single-arm-high-pulley-row', name: 'Kneeling Single-Arm High Pulley Row', muscles: ['Back', 'Biceps'], equipment: 'Cable', pattern: 'horizontal_pull', secondaryPatterns: ['elbow_flexion'], needs: ['cable'], stations: CABLE, instructions: 'Kneeling at the cable, pull the handles to your torso one side at a time, squeezing your shoulder blades, then lower until your arm is straight.' },

  // Shoulders (#472)
  { id: 'cable-shoulder-press', name: 'Cable Shoulder Press', muscles: ['Shoulders', 'Triceps'], equipment: 'Cable', pattern: 'vertical_push', secondaryPatterns: ['elbow_extension'], needs: ['cable'], stations: CABLE, instructions: 'Standing, press the handles from shoulder height straight overhead, then lower with control.' },
  { id: 'seated-cable-shoulder-press', name: 'Seated Cable Shoulder Press', muscles: ['Shoulders', 'Triceps'], equipment: 'Cable', pattern: 'vertical_push', secondaryPatterns: ['elbow_extension'], needs: ['cable'], stations: CABLE, instructions: 'Seated, press the handles from shoulder height straight overhead, then lower with control.' },
  { id: 'cable-rear-delt-fly', name: 'Cable Rear Delt Fly', muscles: ['Shoulders'], equipment: 'Cable', pattern: 'shoulder_horizontal_abduction', needs: ['cable'], stations: CABLE, instructions: 'Hinge forward and raise the handles out to the sides, squeezing your rear delts at the top, then lower slowly.' },
  { id: 'cable-seated-lateral-raise', name: 'Cable Seated Lateral Raise', muscles: ['Shoulders', 'Back'], equipment: 'Cable', pattern: 'shoulder_abduction', needs: ['cable'], stations: CABLE, instructions: 'Seated, raise the handles out to your sides to shoulder height, keeping a slight bend in your elbows, then lower slowly.' },
  { id: 'seated-side-lateral-raise', name: 'Seated Side Lateral Raise', muscles: ['Shoulders'], equipment: 'Dumbbell', pattern: 'shoulder_abduction', needs: ['dumbbell', 'bench'], instructions: 'Seated, raise the dumbbells out to your sides to shoulder height, keeping a slight bend in your elbows, then lower slowly.' },
  { id: 'dumbbell-one-arm-shoulder-press', name: 'Dumbbell One-Arm Shoulder Press', muscles: ['Shoulders', 'Triceps'], equipment: 'Dumbbell', pattern: 'vertical_push', secondaryPatterns: ['elbow_extension'], needs: ['dumbbell'], instructions: 'Standing, press the dumbbells from shoulder height straight overhead, one side at a time, then lower with control.' },
  { id: 'reverse-machine-flyes', name: 'Reverse Machine Flyes', muscles: ['Shoulders'], equipment: 'Machine', pattern: 'shoulder_horizontal_abduction', needs: ['machine'], stations: ['pec-deck'], instructions: 'Sit facing the machine pad, pull the handles out to your sides, squeezing your rear delts, then return slowly.' },

  // Biceps (#472)
  { id: 'seated-dumbbell-curl', name: 'Seated Dumbbell Curl', muscles: ['Biceps'], equipment: 'Dumbbell', pattern: 'elbow_flexion', needs: ['dumbbell', 'bench'], instructions: 'Seated, curl the dumbbells to your shoulders while keeping your elbows pinned to your sides, then lower slowly to full extension.' },
  { id: 'lying-cable-curl', name: 'Lying Cable Curl', muscles: ['Biceps'], equipment: 'Cable', pattern: 'elbow_flexion', needs: ['cable'], stations: CABLE, instructions: 'Lying back, curl the handles to your shoulders while keeping your elbows pinned to your sides, then lower slowly to full extension.' },
  { id: 'ez-bar-curl', name: 'EZ-Bar Curl', muscles: ['Biceps'], equipment: 'Barbell', pattern: 'elbow_flexion', needs: ['barbell'], instructions: 'Standing, curl the EZ-bar to your shoulders while keeping your elbows pinned to your sides, then lower slowly to full extension.' },

  // Triceps (#472)
  { id: 'dips-triceps-version', name: 'Dips - Triceps Version', muscles: ['Triceps', 'Chest', 'Shoulders'], equipment: 'Bodyweight', pattern: 'elbow_extension', needs: ['dip-bars'], instructions: 'With your hands supporting your weight and elbows tucked, lower your body by bending your elbows, then press back up until your arms are straight.' },
  { id: 'cable-one-arm-tricep-extension', name: 'Cable One Arm Tricep Extension', muscles: ['Triceps'], equipment: 'Cable', pattern: 'elbow_extension', needs: ['cable'], stations: CABLE, instructions: 'With your elbows at your sides, push the handles down until your arms are straight, then return slowly.' },
  { id: 'incline-push-up-close-grip', name: 'Incline Push-Up Close-Grip', muscles: ['Triceps', 'Chest', 'Shoulders'], equipment: 'Bodyweight', pattern: 'horizontal_push', secondaryPatterns: ['elbow_extension'], needs: [], instructions: 'In a push-up position with your hands elevated on a bench or step, with a close grip, lower your chest toward your hands, then press back up until your arms are extended.' },
  { id: 'kettlebell-overhead-triceps-extension', name: 'Kettlebell Overhead Triceps Extension', muscles: ['Triceps', 'Shoulders', 'Core'], equipment: 'Kettlebell', pattern: 'elbow_extension', needs: ['kettlebell'], instructions: 'Hold the kettlebell overhead, bend your elbows to lower it behind your head, then straighten your arms back up, keeping your upper arms still.' },
  { id: 'tricep-dumbbell-kickback', name: 'Tricep Dumbbell Kickback', muscles: ['Triceps'], equipment: 'Dumbbell', pattern: 'elbow_extension', needs: ['dumbbell'], instructions: 'Hinge forward with your upper arm fixed at your side, extend your elbow straight back, then return with control.' },

  // Quads (#472)
  { id: 'barbell-step-ups', name: 'Barbell Step Ups', muscles: ['Quads', 'Calves', 'Glutes', 'Hamstrings'], equipment: 'Barbell', pattern: 'lunge', secondaryPatterns: ['squat'], needs: ['barbell', 'box'], instructions: 'Step onto a box or bench, driving through the working leg, then step back down under control.' },
  { id: 'dumbbell-lunges', name: 'Dumbbell Lunges', muscles: ['Quads', 'Calves', 'Glutes', 'Hamstrings'], equipment: 'Dumbbell', pattern: 'lunge', secondaryPatterns: ['squat'], needs: ['dumbbell'], instructions: 'Step into a lunge with the dumbbells, lower your back knee toward the floor, then drive back up through your front leg.' },
  { id: 'single-leg-leg-extension', name: 'Single-Leg Leg Extension', muscles: ['Quads'], equipment: 'Machine', pattern: 'knee_extension', needs: ['machine'], stations: ['leg-extension'], instructions: 'Extend your knee fully against the pad, pause, then lower with control.' },

  // Hamstrings (#472)
  { id: 'kettlebell-one-legged-deadlift', name: 'Kettlebell One-Legged Deadlift', muscles: ['Hamstrings', 'Glutes', 'Back'], equipment: 'Kettlebell', pattern: 'hinge', secondaryPatterns: [], needs: ['kettlebell'], instructions: 'With one hand on the weight, hinge at the hips with a flat back and soft knees, lower the kettlebell along your legs, then drive your hips forward to stand.' },
  { id: 'one-arm-kettlebell-swings', name: 'One-Arm Kettlebell Swings', muscles: ['Hamstrings', 'Calves', 'Glutes', 'Back', 'Shoulders'], equipment: 'Kettlebell', pattern: 'hinge', secondaryPatterns: [], needs: ['kettlebell'], instructions: 'Hinge and hike the kettlebell back between your legs, then snap your hips forward so it floats to chest height, letting it fall back into the next hinge.' },
  { id: 'lunge-pass-through', name: 'Lunge Pass Through', muscles: ['Hamstrings', 'Calves', 'Glutes', 'Quads'], equipment: 'Kettlebell', pattern: 'lunge', secondaryPatterns: ['squat'], needs: ['kettlebell'], instructions: 'Step into a lunge with the kettlebell, lower your back knee toward the floor, then drive back up through your front leg.' },
  { id: 'smith-machine-stiff-legged-deadlift', name: 'Smith Machine Stiff-Legged Deadlift', muscles: ['Hamstrings', 'Glutes', 'Back'], equipment: 'Machine', pattern: 'hinge', secondaryPatterns: [], needs: ['machine'], stations: ['smith-machine'], instructions: 'Hinge at the hips with a flat back and soft knees, lower the machine along your legs, then drive your hips forward to stand.' },
  { id: 'stiff-legged-barbell-deadlift', name: 'Stiff-Legged Barbell Deadlift', muscles: ['Hamstrings', 'Glutes', 'Back'], equipment: 'Barbell', pattern: 'hinge', secondaryPatterns: [], needs: ['barbell'], instructions: 'Hinge at the hips with a flat back and soft knees, lower the bar along your legs, then drive your hips forward to stand.' },
  { id: 'stiff-legged-dumbbell-deadlift', name: 'Stiff-Legged Dumbbell Deadlift', muscles: ['Hamstrings', 'Glutes', 'Back'], equipment: 'Dumbbell', pattern: 'hinge', secondaryPatterns: [], needs: ['dumbbell'], instructions: 'Hinge at the hips with a flat back and soft knees, lower the dumbbells along your legs, then drive your hips forward to stand.' },

  // Glutes (#472)
  { id: 'single-leg-glute-bridge', name: 'Single Leg Glute Bridge', muscles: ['Glutes', 'Hamstrings'], equipment: 'Bodyweight', pattern: 'hip_extension', secondaryPatterns: [], needs: [], instructions: 'Lie on your back with knees bent, drive your hips up, squeezing your glutes, then lower slowly.' },
  { id: 'one-legged-cable-kickback', name: 'One-Legged Cable Kickback', muscles: ['Glutes', 'Hamstrings'], equipment: 'Cable', pattern: 'hip_extension', secondaryPatterns: [], needs: ['cable'], stations: CABLE, instructions: 'With the strap or weight attached to your ankle, kick your leg straight back while keeping your torso still, then return with control.' },

  // Calves (#472)
  { id: 'standing-barbell-calf-raise', name: 'Standing Barbell Calf Raise', muscles: ['Calves'], equipment: 'Barbell', pattern: 'calf_raise', secondaryPatterns: [], needs: ['barbell'], instructions: 'Standing tall with the bar loaded, rise onto the balls of your feet as high as you can, pause, then lower your heels slowly.' },
  { id: 'dumbbell-seated-one-leg-calf-raise', name: 'Dumbbell Seated One-Leg Calf Raise', muscles: ['Calves'], equipment: 'Dumbbell', pattern: 'calf_raise', secondaryPatterns: [], needs: ['dumbbell', 'bench'], instructions: 'Seated with your knees bent with the dumbbells loaded, rise onto the balls of your feet as high as you can, pause, then lower your heels slowly.' },
  { id: 'smith-machine-calf-raise', name: 'Smith Machine Calf Raise', muscles: ['Calves'], equipment: 'Machine', pattern: 'calf_raise', secondaryPatterns: [], needs: ['machine'], stations: ['smith-machine'], instructions: 'Standing tall with the machine loaded, rise onto the balls of your feet as high as you can, pause, then lower your heels slowly.' },

  // Core (#472)
  { id: 'cable-seated-crunch', name: 'Cable Seated Crunch', muscles: ['Core'], equipment: 'Cable', pattern: 'core_flexion', needs: ['cable'], stations: CABLE, instructions: 'Seated, crunch or curl your torso forward against resistance, then return under control.' },
  { id: 'dead-bug', name: 'Dead Bug', muscles: ['Core'], equipment: 'Bodyweight', pattern: 'core_stability', needs: [], instructions: 'Lie on your back with knees and hips bent to 90 degrees, flatten your lower back into the floor, then extend one arm and the opposite leg out straight while keeping your back flat, alternating sides.' },
];

/**
 * Variations that train the same thing the same way. A day never holds two
 * from one group; the swap list skips them for the same reason.
 */
export const INCOMPATIBLE_GROUPS: string[][] = [
  ['push-up', 'diamond-push-up'],
  ['dumbbell-floor-press', 'dumbbell-bench-press'],
  ['dumbbell-overhead-triceps-extension', 'overhead-triceps-extension'],
  ['deadlift', 'romanian-deadlift', 'dumbbell-romanian-deadlift'],
  ['dumbbell-row', 'kettlebell-row'],
  ['arnold-press', 'dumbbell-shoulder-press', 'overhead-press', 'kettlebell-press'],
  ['goblet-squat', 'kettlebell-goblet-squat', 'bodyweight-squat'],
  ['walking-lunge', 'bodyweight-lunge'],
];

export function areIncompatible(a: string, b: string): boolean {
  return a !== b && INCOMPATIBLE_GROUPS.some((group) => group.includes(a) && group.includes(b));
}

/**
 * (#442) Pairs that train the same two muscles in a different list order: Pull-Up (`['Back',
 * 'Biceps']`) and Chin-Up (`['Biceps', 'Back']`) are a grip difference, not a different primary
 * muscle. Keeps the swap filter exact for every other pair, which must still share `muscles[0]`.
 */
export const SAME_PRIMARY_GROUPS: string[][] = [
  ['pull-up', 'chin-up'],
];

/** Whether two exercises count as the same primary muscle for a swap: exact match, or a listed pair. */
export function samePrimaryMuscle(a: Exercise, b: Exercise): boolean {
  return a.muscles[0] === b.muscles[0] || SAME_PRIMARY_GROUPS.some((group) => group.includes(a.id) && group.includes(b.id));
}

/**
 * (#360) Additions unpublished since this phone cached them: readable by id so history keeps their name,
 * photo and units, but never in `EXERCISES`, so planning, Switch and Replace never offer them.
 */
export const RETIRED_EXERCISES = new Map<string, Exercise>();

export function exerciseById(id: string): Exercise | undefined {
  return EXERCISES.find((e) => e.id === id) ?? RETIRED_EXERCISES.get(id);
}
