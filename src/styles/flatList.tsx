import { StyleSheet } from 'react-native';
import type { ViewStyle } from 'react-native';
import { fonts, getColors, Colors } from '../styles/base';
const flexButton: ViewStyle = {
  flex: 1,
  paddingVertical: 8,
  borderRadius: 5,
  alignItems: 'center',
  justifyContent: 'center',
};
export const dynamicDeviceFlatListStyles = () => {
  const colors: Colors = getColors();
  return StyleSheet.create({
    list: {
      width: '100%',
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      width: '100%',
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    buttonText: {
      color: colors.text,
      fontSize: fonts.mediumFontSize,
      textAlign: 'center',
    },
    wakeButton: {
      ...flexButton,
      backgroundColor: '#40826D',
    },
    shutdownButton: {
      ...flexButton,
      backgroundColor: '#c2410c',
    },
    shutdownButtonText: {
      color: '#ffffff',
      fontSize: fonts.mediumFontSize,
      textAlign: 'center',
    },
    editOrSubmitButton: {
      ...flexButton,
      backgroundColor: colors.saveOrEditButtonColor,
    },
    deleteButton: {
      ...flexButton,
      backgroundColor: colors.deleteOrCancelButtonColor,
    },
    rowOuter: {
      position: 'relative',
      flexDirection: 'column',
      overflow: 'hidden',
      borderRadius: 8,
      borderWidth: 2,
      borderColor: colors.borderColor,
      backgroundColor: '#2B2B2B',
      marginVertical: 10,
      height: 70,
    },
    rowText: {
      fontSize: fonts.mediumFontSize,
      color: colors.text,
      textAlign: 'left',
      flex: 2,
    },
    cardContent: {
      width: '100%',
      flex: 1,
      justifyContent: 'center',
      backgroundColor: '#121212',
      borderWidth: 1,
      borderColor: colors.borderColor,
      borderRadius: 6,
      zIndex: 2,
    },
    // 操作层（编辑/删除）：始终位于卡片下方、靠右固定宽度。左滑时卡片整体左移，
    // 露出这片区域，因此这里只负责布局与底色，不叠加淡入/从右侧滑入的浮层动画。
    actionsBehind: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      width: 176,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      gap: 10,
      backgroundColor: '#2B2B2B',
      zIndex: 1,
    },
    actionButton: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionButtonText: {
      color: '#ffffff',
      fontSize: fonts.mediumFontSize,
      textAlign: 'center',
      fontWeight: 'bold',
    },
    editActionBg: {
      backgroundColor: colors.saveOrEditButtonColor,
    },
    deleteActionBg: {
      backgroundColor: colors.deleteOrCancelButtonColor,
    },
  });
};
