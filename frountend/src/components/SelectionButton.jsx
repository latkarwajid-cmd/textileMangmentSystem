import React from 'react';
import { Check } from 'lucide-react';

export const SelectionButton = ({
  selected,
  onClick,
  disabled = false,
  ariaLabel,
  title,
  selectedLabel = 'Selected',
  unselectedLabel = 'Select',
}) => (
  <button
    type="button"
    className={`btn ${selected ? 'btn-primary' : 'btn-secondary'}`}
    onClick={onClick}
    disabled={disabled}
    aria-pressed={selected}
    aria-label={ariaLabel}
    title={title}
    style={{ minWidth: 88, justifyContent: 'center', padding: '6px 10px' }}
  >
    {selected && <Check size={14} />}
    {selected ? selectedLabel : unselectedLabel}
  </button>
);
