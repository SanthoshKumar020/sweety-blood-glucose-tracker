import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import Toast from './Toast';

describe('Toast', () => {
  it('shows the message with a polite live region', () => {
    render(<Toast message="Reading added." />);
    const toast = screen.getByRole('status');
    expect(toast).toHaveTextContent('Reading added.');
  });

  it('renders nothing without a message', () => {
    const { container } = render(<Toast message="" />);
    expect(container).toBeEmptyDOMElement();
  });
});
