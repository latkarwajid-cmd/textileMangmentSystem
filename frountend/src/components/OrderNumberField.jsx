import React from 'react';

export const OrderNumberField = ({ orders, value, onChange, required = false, className = '' }) => (
  <div className={`form-group ${className}`.trim()}>
    <label>Order No{required ? ' *' : ''}</label>
    <select
      className="form-control"
      value={value}
      onChange={event => onChange(event.target.value)}
      required={required}
    >
      <option value="">-- Select Order No --</option>
      {orders.map(order => (
        <option key={order.orderId} value={order.orderNo}>
          {order.orderNo} ({order.party?.partyName || 'No Party'})
        </option>
      ))}
    </select>
  </div>
);