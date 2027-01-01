import { colors } from '../theme';
import React from 'react';
import { Platform, StatusBar, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import SplashScreen from '../screens/SplashScreen';
import LoginScreen from '../screens/LoginScreen';
import SignupScreen from '../screens/SignupScreen';
import HomeScreen from '../screens/HomeScreen';
import MyAppointments from '../screens/MyAppointments';
import ProfileScreen from '../screens/ProfileScreen';
import AlimDashboard from '../screens/alim/AlimDashboard';
import AlimAppointments from '../screens/alim/AlimAppointments';
import NewRequests from '../screens/alim/NewRequests';
import AlimAvailability from '../screens/alim/AlimAvailability';
import AlimHistory from '../screens/alim/AlimHistory';
import AlimProfile from '../screens/alim/AlimProfile';
import RequestsScreen from '../screens/RequestsScreen';
import Step1_FiqhSelection from '../screens/booking/Step1_FiqhSelection';
import Step2_Location from '../screens/booking/Step2_Location';
import Step3_DateTime from '../screens/booking/Step3_DateTime';
import Step4_NearbyAalims from '../screens/booking/Step4_NearbyAalims';
import Step5_ReviewConfirm from '../screens/booking/Step5_ReviewConfirm';
import QuranTeachingScreen from '../screens/QuranTeachingScreen';
import QuranTutorSearchScreen from '../screens/QuranTutorSearchScreen';
import QuranChildrenScreen from '../screens/QuranChildrenScreen';
import QuranChildProfileScreen from '../screens/QuranChildProfileScreen';
import AlimParentProfile from '../screens/alim/AlimParentProfile';
import AlimTeachingAttendance from '../screens/alim/AlimTeachingAttendance';
import AlimStudentProfile from '../screens/alim/AlimStudentProfile';

const Stack = createStackNavigator();

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.brand,
  },
});

const AppNavigator = () => {
  return (
    <SafeAreaProvider>
      <SafeAreaView
        edges={Platform.OS === 'android' ? ['top'] : []}
        style={styles.safeArea}
      >
        <StatusBar backgroundColor={colors.brand} barStyle="light-content" />
        <NavigationContainer>
          <Stack.Navigator
            initialRouteName="Splash"
            screenOptions={{
              headerShown: false,
              cardStyle: { backgroundColor: colors.canvas },
            }}
          >
            {/* Main Screens */}
            <Stack.Screen name="Splash" component={SplashScreen} />
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Signup" component={SignupScreen} />
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen name="MyAppointments" component={MyAppointments} />
            <Stack.Screen name="Profile" component={ProfileScreen} />
            <Stack.Screen
              name="QuranTeaching"
              component={QuranTeachingScreen}
            />
            <Stack.Screen
              name="QuranTutorSearch"
              component={QuranTutorSearchScreen}
            />
            <Stack.Screen name="QuranChildren" component={QuranChildrenScreen} />
            <Stack.Screen
              name="QuranChildProfile"
              component={QuranChildProfileScreen}
            />

            {/* Alim Screens */}
            <Stack.Screen name="AlimDashboard" component={AlimDashboard} />
            <Stack.Screen name="NewRequests" component={NewRequests} />
            <Stack.Screen name="AlimAppointments" component={AlimAppointments} />
            <Stack.Screen
              name="AlimAvailability"
              component={AlimAvailability}
            />
            <Stack.Screen name="AlimHistory" component={AlimHistory} />
            <Stack.Screen name="AlimProfile" component={AlimProfile} />
            <Stack.Screen
              name="AlimTeachingAttendance"
              component={AlimTeachingAttendance}
            />
            <Stack.Screen
              name="AlimStudentProfile"
              component={AlimStudentProfile}
            />
            <Stack.Screen
              name="AlimParentProfile"
              component={AlimParentProfile}
            />
            <Stack.Screen
              name="CompletedAppointments"
              component={AlimHistory}
            />
            <Stack.Screen name="RequestsScreen" component={RequestsScreen} />

            {/* Booking Flow Screens */}
            <Stack.Screen
              name="Step1_FiqhSelection"
              component={Step1_FiqhSelection}
            />
            <Stack.Screen name="Step2_Location" component={Step2_Location} />
            <Stack.Screen name="Step3_DateTime" component={Step3_DateTime} />
            <Stack.Screen name="Step4_NearbyAalims" component={Step4_NearbyAalims} />
            <Stack.Screen
              name="Step5_ReviewConfirm"
              component={Step5_ReviewConfirm}
            />
          </Stack.Navigator>
        </NavigationContainer>
      </SafeAreaView>
    </SafeAreaProvider>
  );
};

export default AppNavigator;
