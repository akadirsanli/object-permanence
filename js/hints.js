/*
 * hints.js - help, one step at a time. The first line of every room is only a
 * nudge. After it come the steps of one full solution, written so that both a
 * person and test/hints.js can follow them to the letter.
 *
 * at    where to stand            aim   [yaw, pitch] in degrees
 * do    what finishes the step: go, shoot, put or enter
 * print which one: 'first' or 'last' in the pocket
 * beat  [period, moment, open for]: when to press, on the section's clock
 * [T|1989] is the key, and the name of the same button on a touch screen.
 */
(function () {
  'use strict';
  const LT = (globalThis.LT = globalThis.LT || {});
  const CAM = '[Right click|Camera]', CROUCH = '[Ctrl or Shift|Crouch]', IN = '[F|Step in]';
  const go = (t, at, o) => Object.assign({ do: 'go', t, at }, o), shoot = (t, at, aim, o) => Object.assign({ do: 'shoot', t, at, aim: aim || [0, 0] }, o);
  const put = (t, at, aim, o) => Object.assign({ do: 'put', t, at, aim: aim || [0, 0] }, o), enter = (t, print) => ({ do: 'enter', t, print });
  LT.HINTS = [
    /* 29 */[
      { nudge: 'There is a bridge out there. It is only in the wrong place.', steps: [
        shoot(`Stand behind the red footbridge on the right. Raise the camera with ${CAM} and take its picture.`, [13.5, 0, -5]),
        put('Hold the print up with [1|the print on the left]. Stand at the gap, look straight across and click to put it down.', [0, 0, -5]),
        go('Walk over it, to the blue doorway.', [0, 0, -33])] },
      { nudge: 'The stairs are the right shape. They are the wrong size.', steps: [
        go(`The way in is low. Hold ${CROUCH} and go under.`, [0, 0, -36], { low: 1 }),
        shoot('Stand in front of the yellow model. Raise the camera, zoom in to 3× with [the wheel|Zoom] and take the picture. A close-up comes out bigger.', [4.2, 0, -35.2], [0, 0], { zoom: 3 }),
        put('Stand back from the high ledge, hold the print up, look straight ahead and put it down.', [-3, 0, -38.4]),
        go('Climb the stairs and go to the light.', [0, 4.2, -57.5], { via: [[-3, -47]] })] }],
    /* 30 */[
      { nudge: 'A wall is a floor that somebody hung wrong.', steps: [
        shoot('Look at the tall green blade on the right, from its thin side, and take its picture.', [6, 0, -6.8], [90, 0]),
        put('Go out on the short pier at the left and look along the gap. Hold the print up and turn it with [E|Turn] until the blade lies low, level with the floor. Then put it down.', [-12, 0, -14.4], [90, 0], { turn: 3, via: [[-12, -7]] }),
        go('The blade is a bridge now. Cross it to the doorway.', [0, 0, -31.5], { via: [[-12, -8], [-0.1, -8.6], [-0.1, -20.5]] })] },
      { nudge: 'Those stairs were built on their side. Tilt your head.', steps: [
        shoot('Stand in front of the sideways stairs on the left and take their picture.', [-17.6, 0, -40.2]),
        put('Stand well back from the high wall. Hold the print up, turn it with [E|Turn] until the stairs stand upright on the floor, and put it down against the wall.', [-8, 0, -31.2], [0, 0], { turn: 3 }),
        go('Climb up and go on to the doorway.', [0, 4, -57], { via: 'stairs' })] },
      { nudge: 'Everything in a picture gets put down. Even when there is nothing in it.', steps: [
        shoot('Look up and take a picture of the empty sky.', [0, 4, -57.4], [0, 80]),
        put('Go up to the red wall, hold up the empty print and put it down. Nothing goes where the wall was.', [0, 4, -61]),
        go('Walk through.', [0, 4, -74.5])] },
      { nudge: 'Putting nothing down takes away everything behind it as well. Crouch and look under the wall.', steps: [
        shoot('There is a bridge behind this wall, on the right, and you need it. First take a picture of the empty sky.', [0, 4, -74.5], [0, 80]),
        put('Go right up to the wall and turn well to the left, so the picture misses the bridge. Put it down there.', [0.4, 4, -78.4], [-50, 0]),
        go('Go through the hole and across the orange bridge.', [0, 4, -100], { via: [[-2, -79.3], [-2, -82], [2.6, -82], [2.6, -95]] })] }],
    /* 31 */[
      { nudge: 'The gap is longer than the tram. But you can stand on a picture, and there is more than one tram in a day.', steps: [
        shoot('Stand over the rails on the right and look along the track to the left. Take the tram’s picture just after it has passed under you.', [12, 0, -15], [-90, 0], { beat: [13, 6.8], via: [[12, -9]] }),
        shoot('Stay there. Do the same again with the next tram.', [12, 0, -15], [-90, 0], { beat: [13, 6.8] }),
        put('Go back to the wide gap, look straight across and put the first one down.', [0, 0, -6], [0, 0], { via: [[12, -6]] }),
        put('Walk out to the end of it and put the second one down from there.', [0, 0, -16.6]),
        go('Cross to the doorway.', [0, 0, -41], { via: [[0, -30]] })] },
      { nudge: 'They line up. Not for long.', steps: [
        shoot('Every eight seconds the four pistons stop for a moment and make stairs. Stand back, wait for it, and take the picture.', [-14, 0, -50.4], [0, 0], { beat: [8, 6.2] }),
        put('Stand back from the high wall and put the stairs against it.', [0, 0, -39.9]),
        go('Climb up and go to the light.', [-1, 4.4, -63.4], { via: [[0, -53]] })] }],
    /* 32 */[
      { nudge: 'You can bring things back from where you have been.', steps: [
        shoot('Take a picture up here first, of anything. It is your way back.', [0, 0, -5]),
        go('Now drop into the gap.', [0, -12, -14.6]),
        shoot('Turn round. The plank you need is under the floor you came from. Take its picture.', [0, -12, -14.6], [180, 0]),
        enter(`Hold up your first print and step into it with ${IN}. The other print comes along.`, 'first'),
        put('You are back on top, with the plank in your pocket. Look across the gap and put it down.', [0, 0, -4.6], [0, 0], { print: 'last' }),
        go('Walk over it, to the doorway.', [0, 0, -33])] },
      { nudge: 'The bridge is late and the door is early. Only you can be both.', steps: [
        shoot('Take a picture as soon as you get here, before the shutter falls. Is it down already? [R|Menu, Start this part again] starts this part again.', [0, 0, -39], [0, 0]),
        shoot('Wait at the right for the crane to bring the bridge. When it is down, take its picture.', [16, 0, -39], [0, 0], { beat: [0, 24] }),
        enter(`Hold up your first print and step into it with ${IN}. The shutter is open again, and you still have the bridge.`, 'first'),
        put('Put the bridge over the gap, straight ahead.', [0, 0, -39], [0, 0], { print: 'last' }),
        go('Run. Under the shutter and to the light.', [0, 0, -69.5])] }],
    /* 33 */[
      { nudge: 'A picture can last longer than an instant.', steps: [
        shoot('Look along the gap where the orange block goes to and fro. When it sets off, press and hold. Let go when it reaches the other side.', [13.5, 0, -5], [0, 0], { beat: [3, 0.02, 1.12] }),
        put('Its whole way across is solid now. Put it over the gap.', [0, 0, -5]),
        go('Cross to the doorway.', [0, 0, -33], { via: [[0, -22]] })] },
      { nudge: 'Decide when to start. Then decide when to stop.', steps: [
        shoot('The pink block climbs away from you, then drops. Press and hold as it leaves the bottom, let go when it stops at the top.', [-12, 0, -45.4], [0, 0], { beat: [4.9, 0.6, 1.8] }),
        put('You have a ramp. Stand back from the high wall and put it down.', [0, 0, -31.9]),
        go('Walk up and go to the light.', [0, 5, -57.4], { via: [[0, -48]] })] }],
    /* 34 */[
      { nudge: 'The bridge used to be here.', steps: [
        shoot('Raise the camera and press [T|1989] for the old lens. It sees this place in 1989, bridge and all. Take that picture.', [0, 0, -5], [0, 0], { lens: 1 }),
        put('Put it down right here.', [0, 0, -5]),
        go('Cross to the doorway.', [0, 0, -35])] },
      { nudge: 'If the bridge can’t come to you, go to the bridge.', steps: [
        shoot('That bridge is stone, so film can’t hold it. But you can walk on it. Take a picture of 1989 with the old lens, [T|1989].', [0, 0, -40], [0, 0], { lens: 1 }),
        enter(`Hold the print up and step into it with ${IN}.`, 'last'),
        go('You are in 1989. Walk across.', [0, 0, -58]),
        shoot('From here the old lens, [T|Now], sees the present. Take that picture.', [0, 0, -58], [0, 0], { lens: 1 }),
        enter(`Step into it with ${IN} to come back.`, 'last'),
        go('Go on to the doorway.', [0, 0, -68.5])] },
      { nudge: 'It is stone now. It wasn’t always.', steps: [
        shoot('In 1989 this wall is still wet. Take a picture with the old lens, [T|1989].', [0, 0, -68.5], [0, 0], { lens: 1 }),
        enter(`Step into it with ${IN}.`, 'last'),
        shoot('Take a picture of the empty sky, with the ordinary lens.', [0, 0, -68.5], [0, 80]),
        put('Look at the wall and put that nothing where it is.', [0, 0, -68.5], [0, 0], { print: 'last' }),
        shoot('Now take a new picture of the present with the old lens, [T|Now]. In an older one the wall is still there.', [0, 0, -68.5], [0, 0], { lens: 1 }),
        enter(`Step into the new print with ${IN}.`, 'last'),
        go('The wall never set. Walk to the light.', [0, 0, -91])] }],
    /* 35 */[
      { nudge: 'A negative takes away what a photograph would have given.', steps: [
        shoot('Stand behind the white beam. Raise the camera, press [N|Negative] for negative, zoom in to 2× and take the picture.', [14, 0, -5], [0, 0], { zoom: 2, neg: 1 }),
        put('Stand in front of the red block, look straight ahead and put it down. It cuts a hole.', [0, 0, -5]),
        go(`The hole is low. Hold ${CROUCH} and go through.`, [0, 0, -27], { low: 1 }),
        go('Go on to the doorway.', [0, 0, -39])] },
      { nudge: 'A tunnel goes where you look.', steps: [
        shoot('Take the white beam’s picture on negative, [N|Negative], without zoom.', [14, 0, -43.6], [0, 0], { neg: 1 }),
        put('Stand in front of the red block and look up a little, about as steep as a staircase. Put it down.', [0, 0, -43.6], [0, 21]),
        go('Walk up the tunnel, to the light.', [0, 5.5, -71])] }],
    /* 36 */[
      { nudge: 'Morning. The camera is on the last roof.', steps: [
        go('Jump from roof to roof. Hold [Space|Jump] to keep jumping. In the air, press A or D and turn the view the same way to go faster.', [0, 2.2, -126.2], { via: 'roofs' }),
        go('Press [F|Timer] at the camera, then go and stand on the mark in front of it.', [0, 2.2, -135.2])] }]
  ];
})();
