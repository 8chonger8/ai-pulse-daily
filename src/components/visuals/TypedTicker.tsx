import { useEffect, useRef } from 'react';
import Typed from 'typed.js';

interface TypedTickerProps {
  strings: string[];
  disabled?: boolean;
}

export function TypedTicker({ strings, disabled = false }: TypedTickerProps) {
  const elRef = useRef<HTMLSpanElement>(null);
  const key = strings.join('||');

  useEffect(() => {
    if (disabled || !elRef.current || strings.length === 0) return;

    const typed = new Typed(elRef.current, {
      strings,
      typeSpeed: 34,
      backSpeed: 18,
      backDelay: 3200,
      startDelay: 250,
      loop: true,
      smartBackspace: true,
      showCursor: true,
      cursorChar: '▍',
    });

    return () => {
      typed.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, disabled]);

  if (disabled) {
    return <span className="truncate">{strings[0] || ''}</span>;
  }

  return <span ref={elRef} />;
}
