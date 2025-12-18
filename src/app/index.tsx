import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetView,
} from "@gorhom/bottom-sheet";
import {
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
} from "expo-audio";
import { StatusBar } from "expo-status-bar";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";
import { TranscribeRealtimeOptions } from "whisper.rn/index.js";
import "../../global.css";

import ModelCard from "../components/ModelCard";
import { useWhisperModels } from "../hooks/useWhisperModels";
export default function Home() {
  const [realtimeTranscriber, setRealtimeTranscriber] = useState<any>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isRealtimeActive, setIsRealtimeActive] = useState(false);
  const [transcriptionResult, setTranscriptionResult] = useState<string>("");
  const [realtimeResult, setRealtimeResult] = useState<string>("");
  const [realtimeFinalResult, setRealtimeFinalResult] = useState<string>("");
  const [error, setError] = useState<string>("");
  const {
    initializeWhisperModel,
    getCurrentModel,
    isDownloading,
    getDownloadProgress,
    currentModelId,
    isInitializingModel,
    whisperContext,
    availableModels,
    modelFiles,
  } = useWhisperModels();

  const bottomSheetRef = useRef<BottomSheet>(null);

  const initializeModal = async (modelId = "base") => {
    try {
      //init  model by passsing modal id
      await initializeWhisperModel(modelId);
    } catch (error) {
      console.log(error);
    }
  };

  // useEffect(() => {
  //   initializeModal();
  // }, []);

  const currentModelLabel = getCurrentModel()?.label || "Model";
  const downloadPercentage = getDownloadProgress(currentModelId || "base") ?? 0;
  const whisperStatus = isDownloading
    ? `Downloading ${currentModelLabel} · ${(downloadPercentage * 100).toFixed(
        0
      )}%`
    : isInitializingModel
      ? "Initializing…"
      : whisperContext
        ? `Ready · ${currentModelLabel}`
        : "Not initialized";

  const storedModels = Object.entries(modelFiles);
  const snapPoints = useMemo(() => ["75%"], []);

  const handlePressOpen = () => {
    bottomSheetRef.current?.expand();
  };

  const renderBackdrop = useCallback(
    (props: any) => (
      <BottomSheetBackdrop
        {...props}
        disappearsOnIndex={-1}
        appearsOnIndex={2}
        opacity={0.2}
      />
    ),
    []
  );

  const ensureMicrophonePermission = async (): Promise<boolean> => {
    const getPermissionText = (blocked: boolean) =>
      blocked
        ? Platform.OS === "android"
          ? "Please enable microphone access in Android Settings to use real-time transcription."
          : "Please enable microphone access in iOS Settings to use real-time transcription."
        : "Microphone permission is required for real-time transcription.";

    try {
      let permissionStatus = await getRecordingPermissionsAsync();

      if (permissionStatus.granted) {
        return true;
      }

      if (!permissionStatus.canAskAgain) {
        Alert.alert("Microphone Permission", getPermissionText(true));
        console.warn("Microphone permission permanently denied.");
        return false;
      }

      permissionStatus = await requestRecordingPermissionsAsync();

      if (permissionStatus.granted) {
        return true;
      }

      const blocked = !permissionStatus.canAskAgain;
      Alert.alert("Microphone Permission", getPermissionText(blocked));
      console.warn("Microphone permission not granted:", permissionStatus);
      return false;
    } catch (err) {
      console.error("Failed to verify microphone permission:", err);
      Alert.alert(
        "Microphone Permission",
        "Unable to verify microphone permission. Please try again."
      );
      return false;
    }
  };

  async function startTranscription() {
    if (!whisperContext) {
      setError("Download a whisper model to start transcription.");
      return;
    }

    //checking for microphone permission
    try {
      const hasPermission = await ensureMicrophonePermission();
      if (!hasPermission) {
        setError("Transcription requires microphone permission.");
        return;
      }

      // start transcribing

      setIsRealtimeActive(true);
      setRealtimeResult("");
      setError("");

      console.log("starting realtime transcription...");

      const realtimeOptions: TranscribeRealtimeOptions = {
        language: "en",
        // Keep the session alive well past the default 30s ceiling so we only stop on user action
        realtimeAudioSec: 300,
        realtimeAudioSliceSec: 20,
        realtimeAudioMinSec: 2,
        audioSessionOnStartIos: {
          category: "PlayAndRecord" as any,
          options: ["MixWithOthers" as any],
          mode: "Default" as any,
        },
        audioSessionOnStopIos: "restore" as any,
      };

      const { stop, subscribe } =
        await whisperContext.transcribeRealtime(realtimeOptions);

      // subscribe to transcription
      subscribe((event: any) => {
        const { isCapturing, data, processTime, recordingTime } = event;

        console.log(
          `Realtime transcribing: ${isCapturing ? "ON" : "OFF"}\n` +
            `Result: ${data?.result || "No result"}\n` +
            `Process time: ${processTime}ms\n` +
            `Recording time: ${recordingTime}ms`
        );

        if (data?.result) {
          const currentResult = data.result.trim();

          // Always update the display - this ensures we never miss updates
          setRealtimeResult(currentResult);

          // Debug logging to help track what's happening
          console.log("📝 Real-time update:", {
            isCapturing,
            length: currentResult.length,
            lastWords: currentResult.split(" ").slice(-5).join(" "), // Last 5 words
            totalWords: currentResult.split(" ").length,
          });
        }

        if (!isCapturing) {
          console.log("Speech segment finished, but continuing to listen...");
          // Don't stop the session - just log that this speech segment ended
          // The transcription will continue listening for more speech
        }
      });

      setRealtimeTranscriber({ stop });
    } catch (err) {
      const errorMessage = `Real-time transcription failed: ${err}`;
      console.error(errorMessage);
      setError(errorMessage);
      Alert.alert("Real-time Error", errorMessage);
      setIsRealtimeActive(false);
    }
  }
  async function stopTranscription() {
    try {
      if (realtimeTranscriber?.stop) {
        await realtimeTranscriber.stop();
        setRealtimeTranscriber(null);
      }

      // Capture the final result before clearing
      const finalTranscript = realtimeResult.trim();
      if (finalTranscript) {
        setRealtimeFinalResult(finalTranscript);
        console.log("Final real-time transcript:", finalTranscript);
      }

      setIsRealtimeActive(false);
      console.log("Real-time transcription stopped");
    } catch (err) {
      console.error("Error stopping real-time transcription:", err);
    }
  }

  return (
    <GestureHandlerRootView>
      <SafeAreaView className="flex-1 p-6 gap-4 bg-white">
        <StatusBar style="dark" />
        <View>
          <Text className="text-[28px] font-bold text-gray-900 mb-2">
            Whisper Transcriber
          </Text>
          <Text className="text-sm text-slate-500">
            Minimal transcription using OpenAI's whisper.rn models.
          </Text>
        </View>
        <View className="flex-row items-center bg-white p-4 border-2 border-gray-300 rounded-lg shadow-md gap-2">
          {whisperContext ? (
            <Ionicons
              className="bg-green-100 rounded-md p-1"
              name="checkmark-done-circle-outline"
              size={24}
              color="#4ade80"
            />
          ) : (
            <MaterialIcons
              className="bg-red-100 rounded-md p-1"
              name="error-outline"
              size={24}
              color="#f87171"
            />
          )}
          <Text className="text-[18px] font-medium text-gray-700">
            Status: {whisperStatus}
          </Text>
        </View>

        <Pressable
          className="items-center bg-blue-400 p-4 rounded-full"
          onPress={handlePressOpen}
        >
          <Text className="text-white font-bold text-[18px]">Select Model</Text>
        </Pressable>

        <View
          className={`${isRealtimeActive ? "bg-[#f5f8ff]" : "bg-white"} p-5 border ${isRealtimeActive ? "border-[#0A84FF]" : "border-[#e5e5ea]"} rounded-2xl mb-6`}
        >
          <Text className="text-xs font-semibold text-[#777777] tracking-widest mb-3">
            LIVE TRANSCRIPTION
          </Text>
          <Text
            className={`text-[16px] leading-6 ${realtimeResult ? "text-[#111111]" : "text-[#8e8e93]"}`}
          >
            {realtimeResult ||
              "Start a live session to see the transcription in realtime."}
          </Text>
        </View>

        <Pressable
          className={`items-center p-4 rounded-full ${isRealtimeActive ? "bg-red-400" : "bg-green-400"}`}
          onPress={isRealtimeActive ? stopTranscription : startTranscription}
        >
          <Text className="text-white font-bold text-[18px]">
            {isRealtimeActive ? "Stop live session" : "Start live session"}
          </Text>
        </Pressable>

        <BottomSheet
          ref={bottomSheetRef}
          index={-1}
          snapPoints={snapPoints}
          enablePanDownToClose
          animateOnMount
          handleIndicatorStyle={{ backgroundColor: "#5A7898" }}
          backdropComponent={renderBackdrop}
        >
          <BottomSheetView className="flex-1 justify-center items-center p-4 gap-2 shadow-md">
            <Text className="text-2xl text-gray-700 font-bold">
              Available Models
            </Text>
            <Text className="text-[16px] text-gray-700">
              Choose a model for transcription.
            </Text>
            <FlatList
              data={availableModels}
              numColumns={2}
              className="w-full"
              contentContainerStyle={styles.modelListContent}
              columnWrapperStyle={styles.modelListColumn}
              renderItem={({ item }) => (
                <ModelCard
                  label={item.label}
                  size={item.size}
                  initializaModel={initializeModal}
                  modelId={item.id}
                  modelFiles={modelFiles}
                  capabilities={item.capabilities}
                />
              )}
              keyExtractor={(item) => item.id}
            />
          </BottomSheetView>
        </BottomSheet>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  modelListContent: {
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  modelListColumn: {
    justifyContent: "space-between",
  },
});
