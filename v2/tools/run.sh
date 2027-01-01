export NODE_PATH=$(npm root -g); cd ~/w; timeout ${T:-100} node shot.cjs "$@"
