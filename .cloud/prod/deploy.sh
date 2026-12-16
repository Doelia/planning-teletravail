#!/bin/bash

set -e

cd "$(dirname "$0")/../.."

export DOCKER_DEFAULT_PLATFORM=linux/amd64
export DOCKER_HOST=ssh://ubuntu@portainer2.doelia.fr
export dockerfile=".cloud/prod/docker-compose.yaml"

docker build . -f .cloud/Dockerfile -t doelia/planning-teletravail:main

docker compose -p planning-teletravail -f $dockerfile up -d --remove-orphans
