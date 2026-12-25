'use client';

import { useEffect, useState } from 'react';

/**
 * A whole-number box (minutes, servings) that you can empty and retype.
 *
 * A controlled type="number" fed `parseInt(v) || 0` snaps back the moment you
 * clear it, so the old value could never be removed. Here what you typed stays
 * as typed while you are in the box; an empty box is stored as 0, which the
 * rest of the app already treats as "not set".
 */
export default function NumberInput({
  value,
  onChange,
  className = '',
  placeholder,
}: {
  value: number;
  onChange: (n: number) => void;
  className?: string;
  placeholder?: string;
}) {
  const toText = (n: number) => (n ? String(n) : '');
  const [text, setText] = useState(() => toText(value));
  const [focused, setFocused] = useState(false);

  // Follow outside changes (recipe loaded, draft restored) while not typing,
  // without wiping a typed "0".
  useEffect(() => {
    if (!focused) setText((t) => (Number(t || 0) === (value || 0) ? t : toText(value)));
  }, [value, focused]);

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      placeholder={placeholder}
      value={text}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '');
        setText(digits);
        onChange(digits ? parseInt(digits, 10) : 0);
      }}
      className={className}
    />
  );
}
