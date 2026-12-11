import React, { useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { DeviceProvider } from './contexts/DeviceContext';
import { TabNavigator } from './components/TabNavigator';
import { CustomHeader } from './components/CustomHeader';
import { MenuModal } from './components/MenuModal';
import { View } from 'react-native';
const App = () => {
  const [isModalVisible, setModalVisible] = useState<boolean>(false);
  return (
    <NavigationContainer>
      <DeviceProvider>
        <View style={{ flex: 1 }}>
          <CustomHeader onMenuPress={() => setModalVisible(true)} />
          <MenuModal
            visible={isModalVisible}
            onClose={() => setModalVisible(false)}
          />
          <TabNavigator />
        </View>
      </DeviceProvider>
    </NavigationContainer>
  );
};
export default App;
