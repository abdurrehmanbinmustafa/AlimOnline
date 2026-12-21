/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

jest.mock('../src/navigation/AppNavigator', () => {
  const React = require('react');
  const { View } = require('react-native');

  return function MockAppNavigator() {
    return <View testID="mock-app-navigator" />;
  };
});

jest.mock('../src/context/AuthContext', () => {
  const React = require('react');

  return {
    AuthProvider: ({ children }) => <>{children}</>,
    AuthContext: React.createContext({}),
  };
});

test('renders correctly', async () => {
  await ReactTestRenderer.act(() => {
    ReactTestRenderer.create(<App />);
  });
});
