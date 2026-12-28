node-red-web-nodes
==================

A collection of [node-red](http://nodered.org) nodes aimed at web services.

**NOTE**: Many of these have now been archived due to their apis being superceded, un-maintained, or ceasing to exist.
They are offered as-is, with no planned enhancements, unless someone offers to help maintain and/or update.

Now requires Node.js 22.13.0 or later.

### Installation

This repository acts as an overall store for these nodes - and is not
intended as a way to install them - unless you really want to do some development.

These nodes are separated into individual npms and available to
install from [npm](https://www.npmjs.com/search?q=node-red-node-).

To install - either use the manage palette option in the editor, or change to
your Node-RED user directory - this is usually `~/.node-red`

        cd ~/.node-red
        npm install node-red-node-{nodename}


### Nodes

 - Amazon S3 (aws)
 - Dropbox (dropbox)
 - Google Calendar (google)
 - Google Directions (google)
 - Google Geocoding (google)
 - Google Places (google)
 - OpenWeatherMap (openweathermap)

Archived nodes are no longer maintained or supported. Their source is available
in [commit 0a77ee9](https://github.com/node-red/node-red-web-nodes/tree/0a77ee952cc6bd1cef6661b4c4ae8b0c0b6aee05).

They include: Box, Darksky, Delicious, Fitbit, Flickr, Forecast, Foursquare, Instagram, Jawboneup, Pinboard, Strava, Tfl, and WeatherUnderground. 

Many now have either better updated, more secure libraries, or better authenticated http APIs that can be called directly.


### Running Tests
To run tests on all of the nodes you will need the node-red runtime:

     npm i node-red-web-nodes
     npm test


### Contributing / Fixes

For simple typos and single line fixes please just raise an issue pointing out
our mistakes. If you need to raise a pull request please read our
[contribution guidelines](https://github.com/node-red/node-red/blob/master/CONTRIBUTING.md)
before doing so.

### Copyright and license

Copyright JS Foundation and other contributors, http://js.foundation under [the Apache 2.0 license](LICENSE).
