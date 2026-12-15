import { View, Text, StatusBar, StyleSheet, Platform } from 'react-native';
import { CustomButton } from '../components/CustomButton';
import { fonts, getColors, Colors } from '../styles/base';
const useCustomHeaderStyles = () => {
  const colors: Colors = getColors();
  return StyleSheet.create({
    header: {
      paddingTop: Platform.OS === 'ios' ? 44 : 24,
      height: Platform.OS === 'ios' ? 60 + 44 : 60 + 24,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 15,
      elevation: 4,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 2,
      backgroundColor: colors.background,
    },
    headerTitle: {
      fontSize: fonts.largeFontSize,
      fontWeight: 'bold',
      backgroundColor: colors.background,
      color: colors.text,
    },
    statusBarBackgroundColor: colors.primary,
    menuButton: {
      padding: 10,
    },
    menuIcon: {
      fontSize: fonts.smallFontSize,
      fontWeight: 'bold',
      color: colors.text,
    },
  });
};
interface CustomHeaderProps {
  onManualPress: () => void;
}
export const CustomHeader = ({ onManualPress }: CustomHeaderProps) => {
  const styles = useCustomHeaderStyles();
  return (
    <View style={styles.header}>
      <StatusBar
        barStyle={'light-content'}
        backgroundColor={styles.statusBarBackgroundColor}
      />
      <Text style={styles.headerTitle}>远程开关机</Text>
      <CustomButton
        title={'📖说明书'}
        onPress={onManualPress}
        buttonStyle={styles.menuButton}
        buttonTextStyle={styles.menuIcon}
      />
    </View>
  );
};
