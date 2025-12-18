import Feather from "@expo/vector-icons/Feather";
import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import React from "react";
import { Pressable, Text, View } from "react-native";

interface ModelFileInfo {
  path: string;
  size: number;
}

interface ModelCardProps {
  label: string;
  size: string;
  modelId: string;
  capabilities: {
    multilingual: boolean;
    quantizable: boolean;
    tdrz?: boolean; // Optional TDRZ capability for native models
  };
  modelFiles: Record<string, ModelFileInfo>;
  initializaModel: (modelId: string) => void;
}

export default function ModelCard({
  label,
  size,
  modelId,
  modelFiles,
  capabilities,
  initializaModel,
}: ModelCardProps) {
  return (
    <Pressable
      className="flex-1 bg-white border border-blue-200 p-2 rounded-lg w-40 m-2 items-center shadow-sm gap-4"
      onPress={() => initializaModel(modelId)}
    >
      {capabilities.quantizable ? (
        <Ionicons name="cube" size={24} color="#64748b" />
      ) : (
        <Ionicons name="cube-outline" size={24} color="#64748b" />
      )}
      <Text className="text-[16px] font-medium">{label}</Text>

      <View className="flex-row items-center gap-2">
        {modelFiles[modelId] ? (
          <MaterialIcons name="download-done" size={16} color="#4ade80" />
        ) : (
          <Feather name="download" size={16} color="gray" />
        )}
        <Text className="text-sm text-gray-600">{size}</Text>
      </View>
    </Pressable>
  );
}
