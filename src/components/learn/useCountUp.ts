// A number that runs up to its value once, for the summary. Display only: callers give
// VoiceOver the final value. With "Reduce Motion" on it is the final value from the start.
import { useEffect, useState } from 'react';

import { motion } from '../../theme';
import { useReducedMotion } from '../../theme/motion';

export function useCountUp(to: number, from = 0, delay = 0) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(from);

  useEffect(() => {
    if (reduced) return;
    const start = Date.now() + delay;
    let frame = 0;
    const tick = () => {
      const t = Math.min(1, Math.max(0, (Date.now() - start) / motion.duration.count));
      const eased = 1 - (1 - t) ** 3;
      setValue(Math.round(from + (to - from) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, from, delay, reduced]);

  return reduced ? to : value;
}
