'use client';

import { useEffect, useState } from 'react';
import { parseQuantity, quantityToText } from '@/lib/utils';

/**
 * A quantity you can type the way a recipe is written: "1/2", "1 1/2", "½",
 * or plain "1.5".
 *
 * A text box, not type="number": the number input refuses "/" outright. What
 * you typed is kept as typed while you are in the box, so "1/" does not snap
 * to zero under your cursor; the stored value is a number all the same, and
 * on leaving the box it is shown back as a fraction where one fits.
 */
export default function QuantityInput({
  value,
  onChange,
  className = '',
  placeholder = 'Qty',
}: {
  value: number;
  onChange: (n: number) => void;
  className?: string;
  placeholder?: string;
}) {
  const [text, setText] = useState(() => quantityToText(value));
  const [focused, setFocused] = useState(false);

  // Follow outside changes (a draft restored, a parse filling the row) while
  // the box is not being typed in.
  useEffect(() => {
    if (!focused) setText(quantityToText(value));
  }, [value, focused]);

  const bad = text.trim() !== '' && parseQuantity(text) === null;

  return (
    <input
      type="text"
      inputMode="text"
      autoComplete="off"
      spellCheck={false}
      placeholder={placeholder}
      value={text}
      aria-invalid={bad || undefined}
      title={bad ? 'Try 1/2, 1 1/2 or 1.5' : undefined}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setText(quantityToText(value));
      }}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseQuantity(e.target.value);
        if (n !== null) onChange(n);
      }}
      className={`${className} ${bad ? 'ring-2 ring-red-400' : ''}`}
    />
  );
}
