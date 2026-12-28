import clsx from 'clsx';
import React from 'react';

interface TextButtonProps {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
}

const LOOKS = {
  primary: 'eink:bg-base-content eink:text-base-100 bg-[#e8c06a] px-5 font-semibold text-[#101728]',
  secondary: 'active:bg-base-content/10 px-4 font-medium',
};

/** Under a note being written: the button that keeps it in gold, the other quiet. */
const TextButton: React.FC<TextButtonProps> = ({
  children,
  onClick,
  disabled = false,
  variant = 'primary',
}) => (
  <button
    type='button'
    className={clsx(
      'h-10 rounded-full text-[15px] transition-transform active:scale-95 disabled:opacity-45 disabled:active:scale-100 sm:h-9 sm:text-sm',
      LOOKS[variant],
    )}
    onClick={onClick}
    disabled={disabled}
  >
    {children}
  </button>
);

export default TextButton;
