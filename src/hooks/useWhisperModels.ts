import { Directory, File, Paths } from "expo-file-system";
import { createDownloadResumable } from "expo-file-system/legacy";
import { useCallback, useState } from "react";
import type { WhisperContext } from "whisper.rn/index.js";
import { initWhisper } from "whisper.rn/index.js";

import {
  DownloadProgressData,
  FileSystemDownloadResult,
} from "expo-file-system/build/legacy/FileSystem.types";

export interface WhisperModel {
  id: string;
  label: string;
  url: string;
  filename: string;
  size: string;
  capabilities: {
    multilingual: boolean;
    quantizable: boolean;
    tdrz?: boolean; // Optional TDRZ capability for native models
  };
}

export const WHISPER_MODELS: WhisperModel[] = [
  {
    id: "tiny-en",
    label: "Tiny Model",
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin",
    filename: "ggml-tiny.en.bin",
    size: "75 MB",
    capabilities: {
      multilingual: false,
      quantizable: false,
    },
  },
  {
    id: "tiny",
    label: "Tiny MultiLanguage",
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin",
    filename: "ggml-tiny.bin",
    size: "75 MB",
    capabilities: {
      multilingual: true,
      quantizable: false,
    },
  },
  {
    id: "base",
    label: "Base Model",
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin",
    filename: "ggml-base.en.bin",
    size: "142 MB",
    capabilities: {
      multilingual: false,
      quantizable: false,
    },
  },
  {
    id: "base-q8",
    label: "Base Quantized",
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en-q8_0.bin",
    filename: "ggml-base.en-q8_0.bin",
    size: "78 MB",
    capabilities: {
      multilingual: false,
      quantizable: true,
    },
  },
  {
    id: "small",
    label: "Small Model",
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en.bin",
    filename: "ggml-small.en.bin",
    size: "466 MB",
    capabilities: {
      multilingual: false,
      quantizable: false,
    },
  },
  {
    id: "small-q8",
    label: "Small Quantized",
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en-q8_0.bin",
    filename: "ggml-small.en-q8_0.bin",
    size: "252 MB",
    capabilities: {
      multilingual: false,
      quantizable: true,
    },
  },
  {
    id: "small-tdrz",
    label: "Small (tdrz)",
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en-tdrz.bin",
    filename: "ggml-small.en-tdrz.bin",
    size: "465 MB",
    capabilities: {
      multilingual: false,
      quantizable: false,
      tdrz: true,
    },
  },
];

interface ModelFileInfo {
  path: string;
  size: number;
}

export const useWhisperModels = () => {
  const [isInitializingModel, setIsInitializingModel] =
    useState<boolean>(false);
  const [modelFiles, setModalFiles] = useState<Record<string, ModelFileInfo>>(
    {}
  );
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [downloadProgress, setDownloadProgress] = useState<
    Record<string, number>
  >({});
  const [currentModelId, setCurrentModelId] = useState<string | null>(null);
  const [vadContext, setVadContext] = useState<any>(null);
  const [whisperContext, setWhisperContext] = useState<WhisperContext | null>(
    null
  );

  async function getModelDirectory() {
    const documentDirectory = Paths.document;

    if (!documentDirectory) {
      throw new Error("document path not found");
    }

    const directory = new Directory(documentDirectory, "whisper-models");
    directory.create({ idempotent: true, intermediates: true });

    return directory;
  }

  async function downloadModel(model: WhisperModel) {
    const directory = await getModelDirectory();

    const file = new File(directory, model.filename);

    //helper

    const updateModelFileInfo = () => {
      try {
        const stats = file.info();

        if (!stats.exists) throw new Error("File not found");
        setModalFiles((prev) => ({
          ...prev,
          [model.id]: {
            path: file.uri,
            size: Number(stats.size) || 0,
          },
        }));
      } catch (statError) {
        console.warn(
          `Failed to stat model file ${model.id} at ${model.url}`,
          statError
        );
        setModalFiles((prev) => ({
          ...prev,
          [model.id]: {
            path: file.uri,
            size: 0,
          },
        }));
      }
    };

    //existingFile info

    let existingInfo;

    try {
      existingInfo = file.info();
    } catch (infoError) {
      console.warn("Failed to read model info", infoError);
      existingInfo = { exists: false };
    }

    if (existingInfo.exists) {
      console.log(`Model ${model.id} already exists at ${file.uri}`);
      updateModelFileInfo();
      return file.uri;
    }

    // download the model

    setIsDownloading(true);

    console.log(`Downloading model ${model.id}`);

    try {
      const downloadResumable = createDownloadResumable(
        model.url,
        file.uri,
        undefined,
        (progressData: DownloadProgressData) => {
          const { totalBytesWritten, totalBytesExpectedToWrite } = progressData;
          const fraction =
            totalBytesExpectedToWrite > 0
              ? totalBytesWritten / totalBytesExpectedToWrite
              : 0;
          setDownloadProgress((prev) => ({
            ...prev,
            [model.id]: fraction,
          }));
          console.log(`Downloading ${(fraction * 100).toFixed(1)}%`);
        }
      );

      const downloadResult = (await downloadResumable.downloadAsync()) as
        | FileSystemDownloadResult
        | undefined;

      if (
        downloadResult &&
        (downloadResult.status === 0 ||
          (downloadResult.status >= 200 && downloadResult.status < 300))
      ) {
        console.log(`Successfully downloaded model`);
        updateModelFileInfo();
        setDownloadProgress((prev) => ({ ...prev, [model.id]: 1 }));
        return file.uri;
      } else {
        throw new Error(
          `Download Failed with status: ${downloadResult?.status}`
        );
      }
    } catch (error) {
      console.log("Error downloading model");
      throw error;
    } finally {
      setIsDownloading(false);
    }
  }

  async function initializeWhisperModel(modelId: string) {
    const model = WHISPER_MODELS.find((m) => m.id === modelId);

    if (!model) {
      alert("We could not find any model with such Id");
      return;
    }

    try {
      setIsInitializingModel(true);

      // download model if not already available
      const modelPath = await downloadModel(model);

      // initialize with model context

      const context = await initWhisper({
        filePath: modelPath,
      });

      setWhisperContext(context);
      setCurrentModelId(modelId);

      console.log(`Whisper Context initialized for ${model.label}`);

      return {
        whisperContext: context,
        vadContext: null,
      };
    } catch (error) {
      console.log(error);
    } finally {
      setIsInitializingModel(false);
    }
  }

  const getModelById = useCallback((modelId: string) => {
    return WHISPER_MODELS.find((m) => m.id === modelId);
  }, []);

  const getCurrentModel = useCallback(() => {
    return currentModelId ? getModelById(currentModelId) : null;
  }, [currentModelId, getModelById]);

  const isModelDownloaded = useCallback(
    (modelId: string) => {
      return modelFiles[modelId] !== undefined;
    },
    [modelFiles]
  );

  const getDownloadProgress = useCallback(
    (modelId: string) => {
      return downloadProgress[modelId] || 0;
    },
    [downloadProgress]
  );

  return {
    // State
    modelFiles,
    downloadProgress,
    isDownloading,
    isInitializingModel,
    whisperContext,
    vadContext,
    currentModelId,

    // Actions
    downloadModel,
    initializeWhisperModel,

    // Helpers
    getModelById,
    getCurrentModel,
    isModelDownloaded,
    getDownloadProgress,

    // Constants
    availableModels: WHISPER_MODELS,
  };
};
