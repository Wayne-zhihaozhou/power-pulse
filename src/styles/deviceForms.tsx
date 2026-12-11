import { StyleSheet, Platform } from 'react-native';
import { fonts, getColors, Colors, dynamicBaseStyles } from './base';
export const useDeviceFormStyles = () => {
  const colors: Colors = getColors();
  const baseStyles = dynamicBaseStyles();
  return StyleSheet.create({
    input: baseStyles.input,
    title: baseStyles.title,
    buttonText: baseStyles.buttonText,
    outerContainer: {
      flex: 1,
      borderRadius: 8,
      backgroundColor: colors.background,
      width: '100%',
    },
    scrollContainer: {
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingBottom: 64,
    },
    formContainer: {
      padding: 15,
      width: '100%',
      maxWidth: 600,
    },
    label: {
      fontSize: fonts.mediumFontSize,
      marginBottom: 5,
      color: colors.text,
    },
    buttonContainer: {
      paddingVertical: 20,
      flexDirection: 'row',
      justifyContent: 'space-evenly',
    },
    editButton: {
      ...baseStyles.button,
      width: 120,
      backgroundColor: colors.saveOrEditButtonColor,
    },
    deleteButton: {
      ...baseStyles.button,
      width: 120,
      backgroundColor: colors.deleteOrCancelButtonColor,
    },
    errorInput: {
      borderColor: 'red',
      borderRadius: 2,
    },
    errorText: {
      color: 'red',
      fontSize: fonts.mediumFontSize,
      fontWeight: 'bold',
      marginBottom: 10,
    },
    divider: {
      height: 1,
      backgroundColor: colors.borderColor,
      marginVertical: 15,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    sectionTitle: {
      fontSize: fonts.mediumFontSize,
      fontWeight: 'bold',
      color: colors.text,
    },
    hint: {
      fontSize: fonts.smallFontSize,
      color: colors.placeholderText,
      marginTop: 2,
      marginBottom: 10,
    },
    privateKeyInput: {
      height: 130,
      textAlignVertical: 'top',
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
      fontSize: fonts.smallFontSize,
    },
    radioGroup: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      marginVertical: 5,
      marginBottom: 10,
    },
    radioContainer: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    radioCircle: {
      width: 24,
      height: 24,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: colors.secondary,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 10,
    },
    radioSelected: {
      backgroundColor: colors.primary,
    },
    radioInnerCircle: {
      width: 12,
      height: 12,
      borderRadius: 6,
      backgroundColor: colors.text,
    },
    radioText: {
      fontSize: fonts.mediumFontSize,
      color: colors.text,
    },
    resetHostKeyButton: {
      ...baseStyles.button,
      width: 180,
      backgroundColor: colors.borderColor,
      alignSelf: 'flex-start',
      marginBottom: 15,
    },
  });
};
