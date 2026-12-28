import { useAtomValue } from "@effect/atom-react";
import { View } from "react-native";

import { steadyNavigationThreadShellsAtom } from "../../state/threads";
import { RainWindow } from "../threads/RainWindow";
import { threadCardSummary } from "../threads/threadListCards";
import { useThreadListNow } from "../threads/use-thread-list-now";

/** RainCode: the rain display in an iPad's detail column while no thread is open. */
export function HomeWeather() {
  const threads = useAtomValue(steadyNavigationThreadShellsAtom);
  const summary = threadCardSummary(threads, useThreadListNow(threads));
  return (
    <View className="w-full max-w-[520px]">
      <RainWindow {...summary} scope={null} />
    </View>
  );
}
