import React from 'react';
import { Image } from 'react-native';

const Logo = ({ size = 120, style }) => (
  <Image
    accessibilityLabel="Alim Online logo"
    source={require('./Logo.png')}
    resizeMode="contain"
    style={[{ width: size, height: size }, style]}
  />
);

export default Logo;