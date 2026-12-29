import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { todayKey } from './date';

/** Local date key (`YYYY-MM-DD`) that refreshes whenever the screen regains focus. */
export function useToday(): string {
  const [today, setToday] = useState<string>(() => todayKey());
  useFocusEffect(
    useCallback(() => {
      setToday(todayKey());
    }, []),
  );
  return today;
}
