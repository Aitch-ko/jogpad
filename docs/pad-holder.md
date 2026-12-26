# Printed pad holder

A tray that holds the CH57x macro pad with 9 keys and 3 knobs on a horizontal
3030 aluminium extrusion, tilted 20° towards you. The pad lies in it loosely,
so you can take it out and hold it in your hand while you look at the nozzle.

![The pad lies in an L-shaped tray with a rounded rim; the back of the tray is bolted to a horizontal 3030 extrusion with two screws](assets/pad-holder/pad-holder.png)

!!! info "Status"
    Printed once in ASA. Not yet tried on a machine: the slot of the extrusion
    and the room for the USB plug are assumed, see [Check first](#check-first).

## Files

- [3MF](assets/pad-holder/jogpad-pad-holder-3030.3mf) to print, with walls and
  infill set
- [STEP](assets/pad-holder/jogpad-pad-holder-3030.step) to change it in CAD

The model is under the
[MIT License](https://github.com/Aitch-ko/jogpad/blob/main/LICENSE), like the
rest of jogpad.

## Check first

| What | The holder is made for |
| --- | --- |
| Pad outline | L shape, 116 mm wide, 120 mm deep with the leg; key block 73 mm deep, leg 35 mm wide; 1 mm of play all round |
| Pad height without keys and knobs | 14 mm |
| USB socket | at the back, at most 32 mm from the middle |
| USB plug | at most about 20 mm long, strain relief included; otherwise use an angled plug |
| Extrusion | 3030, horizontal, with a slot that takes M6 T-nuts |

These pads are sold under many names, so measure yours.

## Print

| Setting | Value |
| --- | --- |
| Material | ABS or ASA |
| Orientation | floor on the bed, as in the 3MF |
| Supports | none |
| Walls | 6 |
| Infill | 70 % |
| Brim | 8 mm, against warping |
| Filament | about 155 g |

The strength depends on the walls and the infill. Check in the slicer that it
took both from the 3MF; an exported STL would lose them.

## Mount

You need two M6x16 button head screws (ISO 7380), two M6 washers and two M6
T-nuts for the extrusion. The screws are 94 mm apart.

1. Choose a place that no moving part of the machine can reach, at any
   position of the axes.
2. Put the T-nuts into the slot and screw the holder on. Tighten the screws
   only moderately: the plastic under the washers gives way.
3. Lead the USB cable down through the slot in the floor, then lay the pad in.
4. Press lightly on the front end. If it cracks or creaks, do not use it.

!!! warning "Not a handrest"
    Do not lean on the holder. In a calculation for ABS, 100 N at the front
    end, a hand leaning on it, left a safety factor of only 2 and bent it by
    6.5 mm. 20 N on the big knob bent it by 1.3 mm. Heat, constant load,
    screws and T-nuts were not part of the calculation, and nothing was
    measured on a printed part.
