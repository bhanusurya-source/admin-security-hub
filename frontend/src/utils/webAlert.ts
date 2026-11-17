import { Alert, AlertButton, Platform } from 'react-native';

// React Native's Alert.alert is a no-op on web; fall back to browser dialogs.
if (Platform.OS === 'web') {
  Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    if (!buttons || buttons.length === 0) {
      window.alert(text);
      return;
    }
    const cancel = buttons.find((b) => b.style === 'cancel');
    const actions = buttons.filter((b) => b !== cancel);
    if (actions.length === 0) {
      window.alert(text);
      cancel?.onPress?.();
      return;
    }
    if (!cancel && actions.length === 1) {
      window.alert(text);
      actions[0].onPress?.();
      return;
    }
    if (window.confirm(text)) {
      actions[actions.length - 1].onPress?.();
    } else {
      cancel?.onPress?.();
    }
  };
}
