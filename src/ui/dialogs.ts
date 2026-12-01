/** Windows opened from anywhere: "Новая цель". */
import { createSignal } from 'solid-js';

const [newGoalOpen, setNewGoalOpen] = createSignal(false);

export { newGoalOpen };

export const openNewGoal = () => setNewGoalOpen(true);
export const closeNewGoal = () => setNewGoalOpen(false);
