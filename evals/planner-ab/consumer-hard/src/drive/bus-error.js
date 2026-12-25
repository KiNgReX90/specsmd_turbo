'use strict';

/** The field bus did not answer. Whether the drive got the request is not known. */
class BusError extends Error {}

module.exports = { BusError };
