import type { Exercise } from '@/src/workouts/types';

export const EXERCISES: readonly Exercise[] = [
  { id: 'jumping-jacks', name: 'Jumping jacks', cue: 'Land softly, arms all the way up.', defaultSecs: 30, defaultReps: null },
  { id: 'squat', name: 'Squat', cue: 'Sit back, heels down, chest tall.', defaultSecs: 30, defaultReps: null },
  { id: 'push-up', name: 'Push-up', cue: 'Body in one line. Knees down if you need to.', defaultSecs: 30, defaultReps: null },
  { id: 'crunch', name: 'Crunch', cue: 'Lift the shoulders. Low back stays down.', defaultSecs: 30, defaultReps: null },
  { id: 'reverse-lunge', name: 'Reverse lunge', cue: 'Step back and switch legs. Front knee tracks the toes.', defaultSecs: 30, defaultReps: null },
  { id: 'glute-bridge', name: 'Glute bridge', cue: 'Drive through the heels and pause at the top.', defaultSecs: 30, defaultReps: null },
  { id: 'diamond-push-up', name: 'Diamond push-up', cue: 'Hands together under the chest. Knees down is fine.', defaultSecs: 30, defaultReps: null },
  { id: 'plank', name: 'Plank', cue: 'Forearms down, ribs tucked, breathe.', defaultSecs: 30, defaultReps: null },
  { id: 'high-knees', name: 'High knees', cue: 'Light and quick. Stay tall.', defaultSecs: 30, defaultReps: null },
  { id: 'forward-lunge', name: 'Forward lunge', cue: 'Short step, back knee dips, switch legs.', defaultSecs: 30, defaultReps: null },
  { id: 'shoulder-tap', name: 'Shoulder tap', cue: 'Hips stay quiet as the hand reaches across.', defaultSecs: 30, defaultReps: null },
  { id: 'side-plank', name: 'Side plank', cue: 'Switch sides halfway. Hips lifted.', defaultSecs: 30, defaultReps: null },
  { id: 'march', name: 'March in place', cue: 'Easy pace. Let the arms swing.', defaultSecs: 45, defaultReps: null },
  { id: 'easy-squat', name: 'Easy squat', cue: 'Sit to a comfortable depth and stand.', defaultSecs: null, defaultReps: 8 },
  { id: 'wall-push-up', name: 'Wall push-up', cue: 'Hands on a wall, body straight.', defaultSecs: null, defaultReps: 8 },
  { id: 'glute-bridge-reps', name: 'Glute bridge', cue: 'Pause at the top. Ribs down.', defaultSecs: null, defaultReps: 8 },
  { id: 'bird-dog', name: 'Bird dog', cue: 'Three each side. Hips stay level.', defaultSecs: null, defaultReps: 6 },
  { id: 'easy-dead-bug', name: 'Dead bug', cue: 'Three each side. Low back stays down.', defaultSecs: null, defaultReps: 6 },
  { id: 'hip-opener', name: 'Standing hip opener', cue: 'Hold a knee in, then switch halfway.', defaultSecs: 45, defaultReps: null },
  { id: 'knee-plank', name: 'Knee plank', cue: 'Knees down, ribs tucked, breathe.', defaultSecs: 45, defaultReps: null },
  { id: 'neck-turns', name: 'Neck turns', cue: 'Look over one shoulder, then the other.', defaultSecs: 40, defaultReps: null },
  { id: 'shoulder-rolls', name: 'Shoulder rolls', cue: 'Slow circles. Drop them from the ears.', defaultSecs: 40, defaultReps: null },
  { id: 'cat-cow', name: 'Cat-cow', cue: 'Move with the breath.', defaultSecs: 40, defaultReps: null },
  { id: 'hip-flexor', name: 'Half-kneeling hip opener', cue: 'Switch sides halfway. Tuck the pelvis.', defaultSecs: 40, defaultReps: null },
  { id: 'figure-four', name: 'Figure-four', cue: 'Ankle over the knee. Switch halfway.', defaultSecs: 40, defaultReps: null },
  { id: 'open-book', name: 'Open book', cue: 'Knees stacked, arm opens to the floor. Switch halfway.', defaultSecs: 40, defaultReps: null },
  { id: 'childs-pose', name: "Child's pose", cue: 'Hips toward the heels, arms long.', defaultSecs: 40, defaultReps: null },
  { id: 'supine-twist', name: 'Supine twist', cue: 'Both shoulders heavy. Switch halfway.', defaultSecs: 40, defaultReps: null },
  { id: 'standing-fold', name: 'Standing fold', cue: 'Soft knees. Let the head hang.', defaultSecs: 40, defaultReps: null },
  { id: 'dead-bug', name: 'Dead bug', cue: 'Alternate sides. Low back stays down.', defaultSecs: null, defaultReps: 8 },
  { id: 'slow-bicycle', name: 'Slow bicycle', cue: 'Alternate slowly. Shoulder toward the knee.', defaultSecs: null, defaultReps: 10 },
];

const byId = new Map(EXERCISES.map((exercise) => [exercise.id, exercise]));

export function exerciseById(id: string): Exercise {
  const exercise = byId.get(id);
  if (!exercise) throw new Error(`Unknown exercise: ${id}`);
  return exercise;
}

export function assertExercise(exercise: Exercise): void {
  if (exercise.id.trim().length === 0 || exercise.name.trim().length === 0 || exercise.cue.trim().length === 0) {
    throw new Error('Exercise name and cue are required');
  }
  const secsOk = exercise.defaultSecs != null && Number.isInteger(exercise.defaultSecs) && exercise.defaultSecs >= 1;
  const repsOk = exercise.defaultReps != null && Number.isInteger(exercise.defaultReps) && exercise.defaultReps >= 1;
  if (secsOk === repsOk) {
    throw new Error(`Exercise ${exercise.id} needs default seconds or reps`);
  }
}

const seen = new Set<string>();
for (const exercise of EXERCISES) {
  if (seen.has(exercise.id)) throw new Error(`Duplicate exercise: ${exercise.id}`);
  seen.add(exercise.id);
  assertExercise(exercise);
}
