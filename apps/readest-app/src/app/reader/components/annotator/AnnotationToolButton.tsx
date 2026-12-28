import clsx from 'clsx';
import React, { useState } from 'react';

interface AnnotationToolButtonProps {
  /** Its name in one word, written under its sign. */
  caption?: string;
  showTooltip: boolean;
  tooltipText: string;
  disabled?: boolean;
  Icon: React.ElementType;
  onClick: () => void;
}

const AnnotationToolButton: React.FC<AnnotationToolButtonProps> = ({
  caption,
  showTooltip,
  tooltipText,
  disabled,
  Icon,
  onClick,
}) => {
  const [buttonClicked, setButtonClicked] = useState(false);
  const handleClick = () => {
    setButtonClicked(true);
    onClick();
  };
  if (caption) {
    return (
      <button
        type='button'
        onClick={handleClick}
        aria-label={tooltipText}
        disabled={disabled}
        className={clsx(
          'flex h-full min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl px-0.5',
          'not-eink:hover:bg-white/10 not-eink:active:bg-white/15 transition-colors disabled:opacity-40',
        )}
      >
        <Icon className='h-[1.375rem] w-[1.375rem] shrink-0' aria-hidden='true' />
        <span className='max-w-full truncate text-[11px] font-medium leading-none'>{caption}</span>
      </button>
    );
  }
  return (
    <div
      className='lg:tooltip lg:tooltip-bottom'
      title={!buttonClicked && showTooltip ? tooltipText : undefined}
    >
      <button
        onClick={handleClick}
        aria-label={tooltipText}
        className={clsx(
          'flex h-8 min-h-8 w-8 items-center justify-center p-0',
          disabled
            ? 'cursor-not-allowed opacity-50'
            : 'not-eink:hover:bg-gray-500 eink:hover:border rounded-md',
        )}
        disabled={disabled}
      >
        <Icon />
      </button>
    </div>
  );
};

export default AnnotationToolButton;
