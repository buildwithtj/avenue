#!/bin/sh
# Renders the pictures with headless Chrome.
cd "$(dirname "$0")" && python3 gen.py || exit 1; T=$(mktemp -d)
shot(){ "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --user-data-dir=$T/$1 --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=2 --virtual-time-budget=6000 --window-size=$2 --screenshot="$PWD/$1.png" "file://$PWD/index.html#${3:-$1}" >/dev/null 2>&1; }
shot dashboard 1440,1230 & shot dashboard-onboarding 1440,1130 dashboard:onbo & shot calendar 1440,980 & shot checkins 1440,980 & shot phone 500,1090 & wait; sips -c 2180 780 phone.png >/dev/null
