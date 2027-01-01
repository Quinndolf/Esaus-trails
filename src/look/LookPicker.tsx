import { useState } from 'react';
import { LOOKS, LOOK_LABELS, getLook, setLook, type Look } from './look';

// "Look" row in Map Layers: pick how the app looks. Saved on the phone.
export function LookPicker() {
  const [look, setCurrent] = useState<Look>(getLook);
  return (
    <>
      <h3 className="sheet-section">Look</h3>
      <div className="look-picker" role="group" aria-label="Look" style={{ display: 'grid', gridTemplateColumns: `repeat(${LOOKS.length}, 1fr)`, gap: 8 }}>
        {LOOKS.map((id) => (
          <button
            key={id}
            className={`basemap-card ${id === look ? 'is-active' : ''}`}
            data-testid={`look-${id}`}
            aria-pressed={id === look}
            onClick={() => { setLook(id); setCurrent(id); }}
          >
            {LOOK_LABELS[id]}
          </button>
        ))}
      </div>
    </>
  );
}
