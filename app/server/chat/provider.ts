import type {AccessMode, ChatAnswer} from '../../shared/types.ts';
import type {TurnOpts} from './runner.ts';

export interface ProviderControls {
  steer(prompt: string, images: string[]): Promise<void>;
  answer(id: string, answer: ChatAnswer): Promise<void>;
}

export type ProviderTurn = TurnOpts & {
  access: AccessMode;
  images: string[];
  controls: (controls: ProviderControls) => void;
};
