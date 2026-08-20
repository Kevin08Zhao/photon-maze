import './ui/styles.css';
import { PhotonMazeApp } from './app/PhotonMazeApp';

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('Photon Maze could not find the application root.');

new PhotonMazeApp(root).start();
