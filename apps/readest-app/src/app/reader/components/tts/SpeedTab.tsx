import React from 'react';
import { getLocale } from '@/utils/misc';
import { useTranslation } from '@/hooks/useTranslation';
import { RATE_PRESETS, formatRate } from '@/utils/ttsPlayer';
import { Card, Choice } from '../parts';
import SpeedWheel from './SpeedWheel';

const SpeedTab: React.FC<{ rate: number; haptics?: boolean; onChange: (rate: number) => void }> = ({
  rate,
  haptics,
  onChange,
}) => {
  const _ = useTranslation();
  return (
    <Card>
      <SpeedWheel value={rate} label={_('Speed')} haptics={haptics} onChange={onChange} />
      <div className='mt-4 grid grid-cols-5 gap-2'>
        {RATE_PRESETS.map((preset) => (
          <Choice key={preset} selected={preset === rate} onClick={() => onChange(preset)}>
            {formatRate(preset, getLocale())}
          </Choice>
        ))}
      </div>
    </Card>
  );
};

export default SpeedTab;
