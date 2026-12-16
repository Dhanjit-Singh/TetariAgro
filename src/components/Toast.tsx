import { CheckCircle2, Info, X, XCircle } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";

export type ToastType = "success" | "error" | "info";

interface ToastProps {
  visible: boolean;
  message: string;
  type?: ToastType;
  duration?: number;
  onHide: () => void;
}

const TOAST_CONFIG = {
  success: {
    background: "#EAF8EF",
    border: "#B7E4C7",
    color: "#168345",
    icon: CheckCircle2,
  },
  error: {
    background: "#FDECEC",
    border: "#F5C2C2",
    color: "#D93434",
    icon: XCircle,
  },
  info: {
    background: "#EAF2FF",
    border: "#C5D8FA",
    color: "#2764C5",
    icon: Info,
  },
};

export default function Toast({
  visible,
  message,
  type = "success",
  duration = 3000,
  onHide,
}: ToastProps) {
  const [mounted, setMounted] = useState(visible);

  const translateY = useRef(new Animated.Value(-30)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const config = TOAST_CONFIG[type];
  const Icon = config.icon;

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (visible) {
      setMounted(true);

      translateY.setValue(-30);
      opacity.setValue(0);

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          useNativeDriver: true,
          tension: 70,
          friction: 9,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start();

      timerRef.current = setTimeout(onHide, duration);
    } else {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: -30,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setMounted(false);
        }
      });
    }

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [visible, message, duration, onHide, translateY, opacity]);

  if (!mounted) return null;

  return (
    <Animated.View
      pointerEvents={visible ? "box-none" : "none"}
      style={[
        styles.wrapper,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <View
        style={[
          styles.container,
          {
            backgroundColor: config.background,
            borderColor: config.border,
          },
        ]}
      >
        <View
          style={[styles.iconBox, { backgroundColor: config.color + "15" }]}
        >
          <Icon size={21} color={config.color} strokeWidth={2.5} />
        </View>

        <Text style={[styles.message, { color: config.color }]}>{message}</Text>

        <Pressable onPress={onHide} hitSlop={10} style={styles.closeButton}>
          <X size={18} color={config.color} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    top: 55,
    left: 16,
    right: 16,
    zIndex: 9999,
    elevation: 20,
  },

  container: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 15,
    borderWidth: 1,
    gap: 11,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },

  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },

  message: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 19,
  },

  closeButton: {
    padding: 3,
  },
});
