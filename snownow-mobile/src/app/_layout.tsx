import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ThemeProvider, useTheme } from '../theme';
import LoginScreen from './login';

// Layout arrel: mostra el login en obrir l'app si no hi ha sessió activa
// i permet continuar en mode convidat per consultar seccions públiques.
export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RootStack />
      </AuthProvider>
    </ThemeProvider>
  );
}

function RootStack() {
  const { scheme, colors } = useTheme();
  const { skier, isGuest, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!skier && !isGuest) {
    return (
      <>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <LoginScreen isGate />
      </>
    );
  }

  return (
    <>
      {/* L'hora i la bateria en clar sobre fons fosc, i a l'inrevés */}
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* Detall d'una estació: s'obre en tocar una targeta de la pestanya Estacions */}
        <Stack.Screen name="estacio/[id]" options={{ headerBackTitle: 'Estacions' }} />
        <Stack.Screen name="comparar" options={{ title: 'Comparar estacions' }} />
        {/* Formulari de reserva de lloguer: puja des de baix per sobre de les pestanyes */}
        <Stack.Screen name="reserva" options={{ presentation: 'modal', title: 'Reserva material' }} />
        {/* Pantalla de login / canvi d'esquiador unificat */}
        <Stack.Screen name="login" options={{ presentation: 'modal', title: 'Compte d’esquiador' }} />
      </Stack>
    </>
  );
}
