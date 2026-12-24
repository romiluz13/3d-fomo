import { Composition } from "remotion";
import { Scene } from "./Scene";

export const MyComposition = () => {
  return (
    <Composition
      id="PaperBoat"
      component={Scene}
      durationInFrames={300}
      fps={30}
      width={1080}
      height={1080}
    />
  );
};
