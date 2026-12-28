import clsx from 'clsx';
import React from 'react';
import { IconExpand } from '@/components/icons/lisetlead';
import { useThemeStore } from '@/store/themeStore';
import { useTranslation } from '@/hooks/useTranslation';
import { Position } from '@/utils/sel';
import Dialog from '@/components/Dialog';
import Popup from '@/components/Popup';
import { RoundButton } from '../parts';

/** A phone, or a window too low for a bubble: the same limit as Dialog's. */
export const isSheetScreen = () => window.innerWidth < 640 || window.innerHeight < 640;

interface WordSheetProps {
  title: string;
  /** At the end of the title's line. */
  action?: React.ReactNode;
  /** What it needs on a phone, in px. */
  sheetHeight: number;
  position: Position;
  trianglePosition: Position;
  popupWidth: number;
  popupHeight: number;
  onDismiss?: () => void;
  children: React.ReactNode;
}

/**
 * What a chosen word opens: a sheet from the bottom of a phone, like the
 * dictionary, and a bubble beside the word on a wider screen.
 */
const WordSheet: React.FC<WordSheetProps> = ({
  title,
  action,
  sheetHeight,
  position,
  trianglePosition,
  popupWidth,
  popupHeight,
  onDismiss,
  children,
}) => {
  const _ = useTranslation();
  const { safeAreaInsets } = useThemeStore();

  if (isSheetScreen()) {
    return (
      <Dialog
        id='word-sheet'
        isOpen
        title={title}
        snapHeight={Math.min(0.92, sheetHeight / window.innerHeight)}
        header={
          <div className='-mt-3 flex h-11 w-full items-center'>
            <RoundButton label={_('Close')} onClick={() => onDismiss?.()}>
              <IconExpand size={24} />
            </RoundButton>
            <h2 className='min-w-0 flex-1 truncate text-center font-bold'>{title}</h2>
            <div className='flex w-11 shrink-0 justify-end'>{action}</div>
          </div>
        }
        bgClassName='!bg-black/20'
        contentClassName='!px-4 !mt-0'
        onClose={() => onDismiss?.()}
      >
        <div style={{ paddingBottom: `${(safeAreaInsets?.bottom || 0) + 12}px` }}>{children}</div>
      </Dialog>
    );
  }

  return (
    <Popup
      trianglePosition={trianglePosition}
      width={popupWidth}
      minHeight={popupHeight}
      maxHeight={720}
      position={position}
      className={clsx('!bg-base-100 text-base-content flex select-text flex-col')}
      triangleClassName='!hidden'
      onDismiss={onDismiss}
    >
      <div className='flex h-12 shrink-0 items-center gap-2 pe-2 ps-4'>
        <h2 className='min-w-0 flex-1 truncate font-bold'>{title}</h2>
        {action}
      </div>
      <div className='min-h-0 flex-1 overflow-y-auto px-4 pb-4'>{children}</div>
    </Popup>
  );
};

export default WordSheet;
