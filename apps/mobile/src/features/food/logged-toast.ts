import type { MealType } from '@thrumwell/db';

import { showToast } from '@/components/ui/toast';

import { dateLabel, MEAL_LABELS, todayLocal } from './format';

/** "Added to lunch", and which day when it isn't today. */
export const loggedToast = (meal: MealType, date: string) =>
  showToast({
    type: 'success',
    text1: `Added to ${MEAL_LABELS[meal].toLowerCase()}`,
    text2: date === todayLocal() ? undefined : dateLabel(date),
  });
