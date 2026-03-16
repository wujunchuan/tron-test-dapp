import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { App } from './App';

test('renders learn react link', () => {
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
    },
  });

  render(<App />);
  const linkElement = screen.getByText(/Select Wallet/iu);
  expect(linkElement).toBeDefined();
});
