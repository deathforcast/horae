import { assertExercise, exerciseById } from '@/src/workouts/exercises';
import type { Routine, RoutineStep } from '@/src/workouts/types';

const fullBody: RoutineStep[] = [
  'jumping-jacks',
  'squat',
  'push-up',
  'crunch',
  'reverse-lunge',
  'glute-bridge',
  'diamond-push-up',
  'plank',
  'high-knees',
  'forward-lunge',
  'shoulder-tap',
  'side-plank',
].map((exerciseId) => ({ exerciseId, workSeconds: 30, restSeconds: 10 }));

const beginner: RoutineStep[] = [
  'march',
  'easy-squat',
  'wall-push-up',
  'glute-bridge-reps',
  'bird-dog',
  'easy-dead-bug',
  'hip-opener',
  'knee-plank',
].map((exerciseId) => ({ exerciseId, workSeconds: 45, restSeconds: 30 }));

const mobility: RoutineStep[] = [
  'neck-turns',
  'shoulder-rolls',
  'cat-cow',
  'hip-flexor',
  'figure-four',
  'open-book',
  'childs-pose',
  'supine-twist',
  'standing-fold',
].map((exerciseId) => ({ exerciseId, workSeconds: 40, restSeconds: 15 }));

const core: RoutineStep[] = ['dead-bug', 'plank', 'slow-bicycle', 'side-plank'].map((exerciseId) => ({
  exerciseId,
  workSeconds: 30,
  restSeconds: 10,
}));

export const ROUTINES: readonly Routine[] = [
  {
    id: 'full-body-7',
    name: '7-minute full body',
    blurb: 'Twelve moves, 30 seconds on and 10 off. A full-body circuit with nothing but the floor.',
    rounds: 1,
    steps: fullBody,
  },
  {
    id: 'beginner-10',
    name: 'Beginner 10',
    blurb: 'Eight easier moves with longer rests. 45 seconds of work, 30 to breathe.',
    rounds: 1,
    steps: beginner,
  },
  {
    id: 'fasted-mobility',
    name: 'Fasted mobility',
    blurb: 'Slow range of motion for an open fast. 40-second holds, no jumping.',
    rounds: 1,
    steps: mobility,
  },
  {
    id: 'core-finisher',
    name: 'Core finisher',
    blurb: 'Two rounds of four. 30 seconds on, 10 off. A short core finish.',
    rounds: 2,
    steps: core,
  },
];

export function routineById(id: string): Routine {
  const routine = ROUTINES.find((item) => item.id === id);
  if (!routine) throw new Error(`Unknown routine: ${id}`);
  return routine;
}

export function findRoutine(id: string): Routine | null {
  return ROUTINES.find((item) => item.id === id) ?? null;
}

export function assertRoutine(routine: Routine): void {
  if (routine.id.trim().length === 0 || routine.name.trim().length === 0 || routine.blurb.trim().length === 0) {
    throw new Error('Routine name is required');
  }
  if (!Number.isInteger(routine.rounds) || routine.rounds < 1 || routine.rounds > 20) {
    throw new Error('Routine rounds are invalid');
  }
  if (routine.steps.length < 1 || routine.steps.length > 20) {
    throw new Error('Routine steps are invalid');
  }
  for (const step of routine.steps) {
    const exercise = exerciseById(step.exerciseId);
    assertExercise(exercise);
    if (!Number.isInteger(step.workSeconds) || step.workSeconds < 1 || step.workSeconds > 600) {
      throw new Error(`Work interval is invalid for ${step.exerciseId}`);
    }
    if (!Number.isInteger(step.restSeconds) || step.restSeconds < 0 || step.restSeconds > 600) {
      throw new Error(`Rest interval is invalid for ${step.exerciseId}`);
    }
  }
}

const routineIds = new Set<string>();
for (const routine of ROUTINES) {
  if (routineIds.has(routine.id)) throw new Error(`Duplicate routine: ${routine.id}`);
  routineIds.add(routine.id);
  assertRoutine(routine);
}
