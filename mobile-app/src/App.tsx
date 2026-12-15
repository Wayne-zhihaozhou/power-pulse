import React, { useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { DeviceProvider } from './contexts/DeviceContext';
import { TabNavigator } from './components/TabNavigator';
import { CustomHeader } from './components/CustomHeader';
import { ManualModal } from './components/ManualModal';
import { View } from 'react-native';
const App = () => {
  const [isManualVisible, setManualVisible] = useState<boolean>(false);
  return (
    <NavigationContainer>
      <DeviceProvider>
        <View style={{ flex: 1 }}>
          <CustomHeader onManualPress={() => setManualVisible(true)} />
          <ManualModal
            visible={isManualVisible}
            onClose={() => setManualVisible(false)}
          />
          <TabNavigator />
        </View>
      </DeviceProvider>
    </NavigationContainer>
  );
};
export default App;
