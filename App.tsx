import React, {useEffect, useState} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  Platform,
  AppState,
  AppStateStatus,
} from 'react-native';
import {NativeModules} from 'react-native';

const {UsageStatsModule} = NativeModules;

const App: React.FC = () => {
  const [totalUsageTime, setTotalUsageTime] = useState<number>(0);
  const [isPermissionGranted, setIsPermissionGranted] = useState<boolean>(false);
  const [appStartTime, setAppStartTime] = useState<number>(Date.now());
  const [isAppActive, setIsAppActive] = useState<boolean>(true);
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  const [hasShownPermissionDialog, setHasShownPermissionDialog] = useState<boolean>(false);

  useEffect(() => {
    checkPermissionAndRequest();
    setAppStartTime(Date.now());
    
    // 앱이 포그라운드로 돌아올 때 권한 다시 확인
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, []);

  const handleAppStateChange = (nextAppState: AppStateStatus) => {
    if (nextAppState === 'active') {
      setIsAppActive(true);
      setAppStartTime(Date.now());
      // 권한이 이미 허용되어 있으면 다시 확인하지 않음
      if (!isPermissionGranted) {
        checkPermissionSilently();
      }
    } else {
      setIsAppActive(false);
    }
  };

  // 팝업 없이 권한만 확인하는 함수
  const checkPermissionSilently = async (): Promise<void> => {
    try {
      if (UsageStatsModule) {
        const granted = await UsageStatsModule.isUsageStatsPermissionGranted();
        setIsPermissionGranted(granted);
        if (granted) {
          startUsageStatsCollection();
        }
      }
    } catch (error) {
      // 조용히 처리
    }
  };

  const checkPermissionAndRequest = async () => {
    if (Platform.OS !== 'android') {
      Alert.alert('알림', '이 기능은 안드로이드에서만 사용 가능합니다.');
      return;
    }

    const hasPermission = await checkPermission();
    if (!hasPermission && !hasShownPermissionDialog) {
      setHasShownPermissionDialog(true);
      showPermissionDialog();
    }
  };

  const checkPermission = async (): Promise<boolean> => {
    try {
      if (UsageStatsModule) {
        const granted = await UsageStatsModule.isUsageStatsPermissionGranted();
        setIsPermissionGranted(granted);
        if (granted) {
          startUsageStatsCollection();
        }
        return granted;
      }
    } catch (error) {
      console.error('권한 확인 오류:', error);
    }
    return false;
  };

  const showPermissionDialog = () => {
    Alert.alert(
      '사용 통계 권한 필요',
      '이 앱은 사용 통계를 수집하기 위해 권한이 필요합니다.\n\n설정 화면으로 이동하여 "UsageStatsApp"에 권한을 허용해주세요.',
      [
        {
          text: '나중에',
          style: 'cancel',
        },
        {
          text: '설정으로 이동',
          onPress: () => openUsageStatsSettings(),
        },
      ],
    );
  };

  const openUsageStatsSettings = async () => {
    try {
      if (UsageStatsModule) {
        await UsageStatsModule.openUsageStatsSettings();
      }
    } catch (error) {
      console.error('설정 열기 오류:', error);
      Alert.alert('오류', '설정 화면을 열 수 없습니다.');
    }
  };

  const startUsageStatsCollection = async () => {
    try {
      if (UsageStatsModule && isPermissionGranted) {
        await UsageStatsModule.startCollection();
        loadUsageTime();
      }
    } catch (error) {
      console.error('UsageStats 시작 오류:', error);
      Alert.alert('오류', '사용 통계 수집을 시작할 수 없습니다.');
    }
  };

  useEffect(() => {
    if (isPermissionGranted) {
      startUsageStatsCollection();
      loadUsageTime();
      // 주기적으로 업데이트 (5초마다 - UsageStats API는 자주 호출할 필요 없음)
      const interval = setInterval(() => {
        if (isPermissionGranted) {
          loadUsageTime();
        }
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [isPermissionGranted]);

  // 실시간으로 시간 표시를 업데이트 (1초마다)
  useEffect(() => {
    if (isPermissionGranted && isAppActive) {
      const interval = setInterval(() => {
        // 현재 시간을 업데이트하여 UI가 리렌더링되도록 함
        setCurrentTime(Date.now());
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isPermissionGranted, isAppActive]);

  const loadUsageTime = async () => {
    if (!isPermissionGranted) {
      return;
    }
    try {
      if (UsageStatsModule) {
        const time = await UsageStatsModule.getTotalUsageTime();
        setTotalUsageTime(time);
      }
    } catch (error: any) {
      // 권한이 없을 때는 오류를 조용히 처리 (콘솔에 출력하지 않음)
      if (error?.message?.includes('permission') || error?.code === 'PERMISSION_DENIED') {
        // 권한 오류는 조용히 처리
        return;
      }
      // 다른 오류만 콘솔에 출력
      console.error('사용 시간 로드 오류:', error);
    }
  };

  const formatTime = (milliseconds: number): string => {
    const seconds = Math.floor(milliseconds / 1000);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}시간 ${minutes}분 ${secs}초`;
    } else if (minutes > 0) {
      return `${minutes}분 ${secs}초`;
    } else {
      return `${secs}초`;
    }
  };

  // 실시간으로 표시할 총 시간 계산 (오늘 0시부터의 사용 시간 + 현재 앱 실행 시간)
  const getDisplayTime = (): number => {
    if (!isPermissionGranted) {
      return 0;
    }
    
    // UsageStats에서 가져온 시간(오늘 0시부터) + 현재 앱이 실행 중인 시간
    // 이렇게 하면 UsageStats가 업데이트되기 전에도 시간이 증가하는 것처럼 보임
    const appRunningTime = isAppActive ? currentTime - appStartTime : 0;
    return totalUsageTime + appRunningTime;
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>스마트폰 사용 통계</Text>
      {isPermissionGranted ? (
        <View style={styles.content}>
          <Text style={styles.label}>총 사용 시간</Text>
          <Text style={styles.time}>{formatTime(getDisplayTime())}</Text>
        </View>
      ) : (
        <View style={styles.content}>
          <Text style={styles.message}>
            사용 통계 권한을 허용해주세요.
          </Text>
          <Text style={styles.hint}>
            {'\n'}위의 권한 요청 팝업에서 "설정으로 이동"을{'\n'}
            클릭하여 권한을 허용해주세요.
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 40,
    color: '#333',
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 18,
    color: '#666',
    marginBottom: 20,
  },
  time: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#2196F3',
  },
  message: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
  },
  hint: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginTop: 10,
  },
});

export default App;

